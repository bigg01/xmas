package main

// Online rooms for the two-player games. The server only pairs players and
// relays their messages: the room creator (player 0) runs the game and sends
// the state, the guest (player 1) sends its input. Clients receive messages as
// Server-Sent Events and send JSON arrays of messages with small POSTs.
//
//   POST /api/rooms               {"game","name"}  open a private room   -> seat
//   POST /api/rooms/match         {"game","name"}  join a waiting public room or open one
//   POST /api/rooms/{code}/join   {"name"}         -> seat
//   GET  /api/rooms/{code}/events?token=...        text/event-stream
//   POST /api/rooms/{code}/send?token=...          [msg, ...]  relayed to the other player
//   POST /api/rooms/{code}/leave?token=...         ends the room for both
//
// Events: {"type":"room",...} on every join/connect/disconnect, {"type":"msg","data":[...]}, {"type":"closed"}.

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	maxRooms     = 300
	maxMsgBytes  = 32 << 10
	roomEmptyTTL = 60 * time.Second // nobody connected
	roomIdleTTL  = 2 * time.Hour    // no messages at all
	waitingTTL   = 30 * time.Minute // nobody joined
	codeLetters  = "ABCDEFGHJKLMNPQRSTUVWXYZ"
)

// Games that can be played online.
var roomGames = map[string]bool{
	"schneeball-pingpong": true,
	"guetzli-tictactoe":   true,
	"schlittespur":        true,
	"guetzli-memory":      true,
	"wiehnachts-dame":     true,
	"chlaus-chlapf":       true,
	"wiehnachts-muehli":   true,
	"schiffli-versaenke":  true,
}

type room struct {
	mu       sync.Mutex
	code     string
	game     string
	public   bool
	tokens   [2]string
	names    [2]string
	online   [2]int
	subs     map[chan []byte]int
	created  time.Time
	lastSeen time.Time
	emptyAt  time.Time
	closed   bool
}

type seat struct {
	Code   string `json:"code"`
	Player int    `json:"player"`
	Token  string `json:"token"`
	Game   string `json:"game"`
}

var (
	roomsMu sync.Mutex
	rooms   = map[string]*room{}
)

func init() {
	http.HandleFunc("/api/rooms", corsMiddleware(handleRooms))
	http.HandleFunc("/api/rooms/", corsMiddleware(handleRooms))
	go janitor()
}

func randomHex(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// newCode returns an unused 4-letter room code (roomsMu held).
func newCode() string {
	for {
		b := make([]byte, 4)
		rand.Read(b)
		for i := range b {
			b[i] = codeLetters[int(b[i])%len(codeLetters)]
		}
		if rooms[string(b)] == nil {
			return string(b)
		}
	}
}

func handleRooms(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/rooms"), "/"), "/")
	if len(parts) == 1 && r.Method == http.MethodPost && (parts[0] == "" || parts[0] == "match") {
		openRoom(w, r, parts[0] == "match")
		return
	}
	if len(parts) != 2 {
		http.Error(w, "Not found", http.StatusNotFound)
		return
	}
	roomsMu.Lock()
	rm := rooms[strings.ToUpper(parts[0])]
	roomsMu.Unlock()
	if rm == nil {
		http.Error(w, "Room not found", http.StatusNotFound)
		return
	}
	switch {
	case parts[1] == "join" && r.Method == http.MethodPost:
		var req struct {
			Name string `json:"name"`
		}
		json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req)
		joinRoom(w, rm, req.Name)
	case parts[1] == "events" && r.Method == http.MethodGet:
		roomEvents(w, r, rm)
	case parts[1] == "send" && r.Method == http.MethodPost:
		roomSend(w, r, rm)
	case parts[1] == "leave" && r.Method == http.MethodPost:
		rm.mu.Lock()
		if rm.playerFor(r.URL.Query().Get("token")) >= 0 {
			rm.closeLocked()
		}
		rm.mu.Unlock()
		w.WriteHeader(http.StatusNoContent)
	default:
		http.Error(w, "Not found", http.StatusNotFound)
	}
}

func openRoom(w http.ResponseWriter, r *http.Request, match bool) {
	var req struct {
		Game string `json:"game"`
		Name string `json:"name"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req); err != nil || !roomGames[req.Game] {
		http.Error(w, "Unknown game", http.StatusBadRequest)
		return
	}
	if match {
		// the oldest public room of this game whose host is connected and waiting.
		// Lock order is always room before roomsMu, so look at a copy of the list.
		var best *room
		for _, rm := range roomList() {
			rm.mu.Lock()
			ok := rm.public && rm.game == req.Game && !rm.closed && rm.tokens[1] == "" && rm.online[0] > 0
			rm.mu.Unlock()
			if ok && (best == nil || rm.created.Before(best.created)) {
				best = rm
			}
		}
		if best != nil {
			joinRoom(w, best, req.Name)
			return
		}
	}
	roomsMu.Lock()
	if len(rooms) >= maxRooms {
		roomsMu.Unlock()
		http.Error(w, "Too many rooms", http.StatusServiceUnavailable)
		return
	}
	now := time.Now()
	rm := &room{code: newCode(), game: req.Game, public: match, subs: map[chan []byte]int{}, created: now, lastSeen: now, emptyAt: now}
	rm.tokens[0] = randomHex(16)
	rm.names[0] = seatName(req.Name, 0)
	rooms[rm.code] = rm
	roomsMu.Unlock()
	writeJSON(w, seat{rm.code, 0, rm.tokens[0], rm.game})
}

func seatName(n string, p int) string {
	if n = cleanName(n); n == "" {
		return []string{"Spieler 1", "Spieler 2"}[p]
	}
	return n
}

func joinRoom(w http.ResponseWriter, rm *room, name string) {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	if rm.closed || rm.tokens[1] != "" {
		http.Error(w, "Room is full", http.StatusConflict)
		return
	}
	rm.tokens[1] = randomHex(16)
	rm.names[1] = seatName(name, 1)
	rm.lastSeen = time.Now()
	rm.broadcastRoomLocked()
	writeJSON(w, seat{rm.code, 1, rm.tokens[1], rm.game})
}

func (rm *room) playerFor(token string) int {
	for i, t := range rm.tokens {
		if t != "" && t == token {
			return i
		}
	}
	return -1
}

func roomEvents(w http.ResponseWriter, r *http.Request, rm *room) {
	fl, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "Streaming unsupported", http.StatusInternalServerError)
		return
	}
	rm.mu.Lock()
	p := rm.playerFor(r.URL.Query().Get("token"))
	if p < 0 || rm.closed {
		rm.mu.Unlock()
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	ch := make(chan []byte, 256)
	rm.subs[ch] = p
	rm.online[p]++
	rm.lastSeen = time.Now()
	rm.broadcastRoomLocked()
	rm.mu.Unlock()

	defer func() {
		rm.mu.Lock()
		delete(rm.subs, ch)
		rm.online[p]--
		if rm.online[0]+rm.online[1] == 0 {
			rm.emptyAt = time.Now()
		}
		rm.broadcastRoomLocked()
		rm.mu.Unlock()
	}()

	h := w.Header()
	h.Set("Content-Type", "text/event-stream")
	h.Set("Cache-Control", "no-store")
	h.Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	w.Write([]byte("retry: 1500\n\n"))
	fl.Flush()
	ping := time.NewTicker(15 * time.Second)
	defer ping.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case msg, open := <-ch:
			if !open {
				return
			}
			w.Write([]byte("data: "))
			w.Write(msg)
			w.Write([]byte("\n\n"))
			fl.Flush()
		case <-ping.C:
			w.Write([]byte(": ping\n\n"))
			fl.Flush()
		}
	}
}

func roomSend(w http.ResponseWriter, r *http.Request, rm *room) {
	var batch []json.RawMessage
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxMsgBytes)).Decode(&batch); err != nil || len(batch) == 0 {
		http.Error(w, "Bad message", http.StatusBadRequest)
		return
	}
	msg, _ := json.Marshal(map[string]interface{}{"type": "msg", "data": batch})
	rm.mu.Lock()
	defer rm.mu.Unlock()
	p := rm.playerFor(r.URL.Query().Get("token"))
	if p < 0 || rm.closed {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	rm.lastSeen = time.Now()
	for ch, q := range rm.subs {
		if q != p {
			select {
			case ch <- msg:
			default: // a stuck client loses this message; the games resync
			}
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

// broadcastRoomLocked tells every subscriber who is in the room (rm.mu held).
func (rm *room) broadcastRoomLocked() {
	for ch, p := range rm.subs {
		msg, _ := json.Marshal(map[string]interface{}{
			"type":   "room",
			"code":   rm.code,
			"game":   rm.game,
			"you":    p,
			"names":  rm.names,
			"joined": [2]bool{rm.tokens[0] != "", rm.tokens[1] != ""},
			"online": [2]bool{rm.online[0] > 0, rm.online[1] > 0},
		})
		select {
		case ch <- msg:
		default:
		}
	}
}

// closeLocked ends the room and tells everybody (rm.mu held).
func (rm *room) closeLocked() {
	if rm.closed {
		return
	}
	rm.closed = true
	for ch := range rm.subs {
		select {
		case ch <- []byte(`{"type":"closed"}`):
		default:
		}
		close(ch)
		delete(rm.subs, ch)
	}
	roomsMu.Lock()
	delete(rooms, rm.code)
	roomsMu.Unlock()
}

func roomList() []*room {
	roomsMu.Lock()
	defer roomsMu.Unlock()
	list := make([]*room, 0, len(rooms))
	for _, rm := range rooms {
		list = append(list, rm)
	}
	return list
}

func roomCount() int {
	roomsMu.Lock()
	defer roomsMu.Unlock()
	return len(rooms)
}

func janitor() {
	for range time.Tick(15 * time.Second) {
		now := time.Now()
		for _, rm := range roomList() {
			rm.mu.Lock()
			empty := rm.online[0]+rm.online[1] == 0
			waiting := rm.tokens[1] == "" && now.Sub(rm.created) > waitingTTL
			if (empty && now.Sub(rm.emptyAt) > roomEmptyTTL) || now.Sub(rm.lastSeen) > roomIdleTTL || waiting {
				rm.closeLocked()
			}
			rm.mu.Unlock()
		}
	}
}
