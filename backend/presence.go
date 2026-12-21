package main

// Who is online right now. Every open page checks in about every 30 s:
//
//	POST /api/presence?id=<tab id>&game=<game id or "hub">   -> {"total": n, "games": {id: n}}
//	POST /api/presence?id=<tab id>&leave=1                   (page closed)
//	GET  /api/presence                                        -> same counts
//
// Kept in memory only; a tab counts as online for presenceTTL after its last check-in.

import (
	"net/http"
	"regexp"
	"sync"
	"time"
)

const (
	presenceTTL = 70 * time.Second
	presenceMax = 20000
)

type presenceEntry struct {
	game string
	seen time.Time
}

var (
	presenceMu  sync.Mutex
	presence    = map[string]presenceEntry{}
	presenceIDs = regexp.MustCompile(`^[A-Za-z0-9_-]{8,40}$`)
)

func init() {
	http.HandleFunc("/api/presence", corsMiddleware(handlePresence))
}

func handlePresence(w http.ResponseWriter, r *http.Request) {
	now := time.Now()
	presenceMu.Lock()
	defer presenceMu.Unlock()
	for id, e := range presence {
		if now.Sub(e.seen) > presenceTTL {
			delete(presence, id)
		}
	}
	switch r.Method {
	case "GET":
	case "POST":
		q := r.URL.Query()
		id, game := q.Get("id"), q.Get("game")
		if !presenceIDs.MatchString(id) {
			http.Error(w, "Bad id", http.StatusBadRequest)
			return
		}
		if q.Get("leave") != "" {
			delete(presence, id)
			break
		}
		if game != "hub" && !knownGames[game] {
			http.Error(w, "Unknown game", http.StatusBadRequest)
			return
		}
		if _, ok := presence[id]; ok || len(presence) < presenceMax {
			presence[id] = presenceEntry{game: game, seen: now}
		}
	default:
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	games := map[string]int{}
	for _, e := range presence {
		games[e.game]++
	}
	writeJSON(w, map[string]interface{}{"total": len(presence), "games": games})
}
