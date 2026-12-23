package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"
	"sort"
	"strings"
	"sync"
	"unicode/utf8"
)

type Score struct {
	Name  string `json:"name"`
	Score int    `json:"score"`
	Level int    `json:"level"`
}

// Store is the on-disk format: one top-10 list per game.
// Old files only had "rankings" (the maze game); they are migrated on load.
type Store struct {
	Games    map[string][]Score `json:"games"`
	Plays    map[string]int     `json:"plays,omitempty"` // games started (page loads), for the hub order
	Rankings []Score            `json:"rankings,omitempty"`
}

const (
	defaultGame = "guetzli-jagd"
	topN        = 10
	maxScore    = 100_000_000
	maxNameLen  = 20
)

// Games that may keep a leaderboard.
var knownGames = map[string]bool{
	"guetzli-jagd":         true,
	"gschaenkli-turm":      true,
	"guetzli-memory":       true,
	"schlittelbahn":        true,
	"chugle-match":         true,
	"schneeballwurf":       true,
	"schneeballschlacht":   true,
	"schlittespur":         true,
	"chlaetter-chindli":    true,
	"grittibaenz-huepfer":  true,
	"iispalast":            true,
	"silvesterlauf":        true,
	"guetzli-rally":        true,
	"schneeball-pingpong":  true,
	"guetzli-tictactoe":    true,
	"wiehnachts-dame":      true,
	"chlaus-chlapf":        true,
	"wiehnachts-muehli":    true,
	"gimpeli-jagd":         true,
	"wiehnachts-woertli":   true,
	"bob-rennen":           true,
	"wiehnachts-solitaer":  true,
	"paeckli-pack":         true,
	"staerne-schlitte":     true,
	"galaxie-post":         true,
	"superhelde-quiz":      true,
	"wiehnachts-million":   true,
	"it-million":           true,
	"ki-million":           true,
	"auto-million":         true,
	"film-million":         true,
	"wiehnachts-suechbild": true,
	"luchswiese-million":   true,
	"wichtel-waeg":         true,
	"gschaenkli-schiebe":   true,
	"logik-test":           true,
	"musik-million":        true,
	"physik-million":       true,
	"formel1-million":      true,
	"zueri-million":        true,
	"marken-million":       true,
	"tier-raetsel":         true,
	"sudoku":               true,
	"wichtel-suechi":       true,
	"wiehnachts-puzzle":    true,
	"raetsel-chischte":     true,
	"bud-spencer-million":  true,
	"staerne-rad":          true,
	"star-wars-million":    true,
	"serien-million":       true,
	"rock-million":         true,
	"schiffli-versaenke":   true,
	"schneeball-flipper":   true,
	"gloeggli-konzert":     true,
	"business-english":     true,
}

var (
	store    = Store{Games: map[string][]Score{}, Plays: map[string]int{}}
	mu       sync.RWMutex
	dataFile = "/app/data/rankings.json"
)

func main() {
	if err := os.MkdirAll("/app/data", 0755); err != nil {
		log.Printf("Warning: could not create data directory: %v", err)
	}
	loadStore()

	http.HandleFunc("/api/scores", corsMiddleware(handleScores))
	http.HandleFunc("/api/scores/reset", corsMiddleware(handleReset))
	http.HandleFunc("/api/plays", corsMiddleware(handlePlays))
	http.HandleFunc("/api/health", corsMiddleware(handleHealth))

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("Server starting on port %s, data file %s", port, dataFile)
	log.Fatal(http.ListenAndServe("0.0.0.0:"+port, nil))
}

func corsMiddleware(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}
		next(w, r)
	}
}

// gameParam returns the requested game ("" = default), or ok=false if unknown.
func gameParam(r *http.Request) (string, bool) {
	g := r.URL.Query().Get("game")
	if g == "" {
		return defaultGame, true
	}
	return g, knownGames[g] || g == "all"
}

func writeJSON(w http.ResponseWriter, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(v)
}

func handleScores(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case "GET":
		getScores(w, r)
	case "POST":
		addScore(w, r)
	default:
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	}
}

func list(game string) []Score {
	if l := store.Games[game]; l != nil {
		return l
	}
	return []Score{}
}

func getScores(w http.ResponseWriter, r *http.Request) {
	game, ok := gameParam(r)
	if !ok {
		http.Error(w, "Unknown game", http.StatusBadRequest)
		return
	}
	mu.RLock()
	defer mu.RUnlock()
	if game == "all" {
		all := map[string][]Score{}
		for g := range knownGames {
			all[g] = list(g)
		}
		plays := map[string]int{}
		for g := range knownGames {
			plays[g] = store.Plays[g]
		}
		writeJSON(w, map[string]interface{}{"games": all, "plays": plays})
		return
	}
	writeJSON(w, map[string]interface{}{"game": game, "rankings": list(game)})
}

func addScore(w http.ResponseWriter, r *http.Request) {
	game, ok := gameParam(r)
	if !ok || game == "all" {
		http.Error(w, "Unknown game", http.StatusBadRequest)
		return
	}
	var s Score
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&s); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}
	s.Name = cleanName(s.Name)
	if s.Name == "" || s.Score <= 0 || s.Score > maxScore || s.Level < 0 || s.Level > 100_000 {
		http.Error(w, "Invalid score", http.StatusBadRequest)
		return
	}

	mu.Lock()
	defer mu.Unlock()
	l := append(list(game), s)
	sort.SliceStable(l, func(i, j int) bool { return l[i].Score > l[j].Score })
	if len(l) > topN {
		l = l[:topN]
	}
	store.Games[game] = l
	saveStore()
	writeJSON(w, map[string]interface{}{"game": game, "rankings": l})
}

// cleanName trims, drops control characters and limits the length.
func cleanName(n string) string {
	n = strings.Map(func(r rune) rune {
		if r < 32 || r == 127 {
			return -1
		}
		return r
	}, strings.TrimSpace(n))
	if utf8.RuneCountInString(n) > maxNameLen {
		n = string([]rune(n)[:maxNameLen])
	}
	return strings.TrimSpace(n)
}

func handleReset(w http.ResponseWriter, r *http.Request) {
	if r.Method != "DELETE" && r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	game, ok := gameParam(r)
	if !ok {
		http.Error(w, "Unknown game", http.StatusBadRequest)
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if game == "all" {
		store.Games = map[string][]Score{}
	} else {
		store.Games[game] = []Score{}
	}
	saveStore()
	writeJSON(w, map[string]interface{}{"game": game, "rankings": list(game)})
}

// handlePlays counts one play of a game: POST /api/plays?game=<id>.
func handlePlays(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	game := r.URL.Query().Get("game")
	if !knownGames[game] {
		http.Error(w, "Unknown game", http.StatusBadRequest)
		return
	}
	mu.Lock()
	defer mu.Unlock()
	store.Plays[game]++
	saveStore()
	writeJSON(w, map[string]interface{}{"game": game, "plays": store.Plays[game]})
}

func handleHealth(w http.ResponseWriter, r *http.Request) {
	mu.RLock()
	defer mu.RUnlock()
	n := 0
	for _, l := range store.Games {
		n += len(l)
	}
	writeJSON(w, map[string]interface{}{
		"status":   "ok",
		"dataFile": dataFile,
		"games":    len(store.Games),
		"rankings": n,
		"rooms":    roomCount(),
	})
}

func loadStore() {
	data, err := os.ReadFile(dataFile)
	if err != nil {
		if os.IsNotExist(err) {
			log.Println("No existing rankings file, starting fresh")
		} else {
			log.Printf("Error reading rankings file: %v", err)
		}
		return
	}
	var s Store
	if err := json.Unmarshal(data, &s); err != nil {
		log.Printf("Error parsing rankings file: %v", err)
		return
	}
	if s.Games == nil {
		s.Games = map[string][]Score{}
	}
	if s.Plays == nil {
		s.Plays = map[string]int{}
	}
	if len(s.Rankings) > 0 && len(s.Games[defaultGame]) == 0 {
		s.Games[defaultGame] = s.Rankings
		log.Printf("Migrated %d old rankings to %q", len(s.Rankings), defaultGame)
	}
	s.Rankings = nil
	store = s
	log.Printf("Loaded rankings for %d games", len(store.Games))
}

func saveStore() {
	data, err := json.MarshalIndent(store, "", "  ")
	if err != nil {
		log.Printf("Error marshaling rankings: %v", err)
		return
	}
	tmp := dataFile + ".tmp"
	if err := os.WriteFile(tmp, data, 0644); err != nil {
		log.Printf("Error writing %s: %v", tmp, err)
		return
	}
	if err := os.Rename(tmp, dataFile); err != nil {
		log.Printf("Error replacing %s: %v", dataFile, err)
	}
}
