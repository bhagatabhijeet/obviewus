package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

const defaultElevenLabsVoiceID = "21m00Tcm4TlvDq8ikWAM" // ElevenLabs' premade "Rachel" voice

type BundleFile struct {
	Path    string `json:"path"`
	Content string `json:"content"`
}

type BundleSelection struct {
	Name  string       `json:"name"`
	Files []BundleFile `json:"files"`
}

// App struct
type App struct {
	ctx context.Context
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

// ChooseBundleFolder opens the native directory picker and returns the selected path.
func (a *App) ChooseBundleFolder() (*BundleSelection, error) {
	root, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Select an OKF bundle folder",
	})
	if err != nil || root == "" {
		return nil, err
	}

	selection := &BundleSelection{Name: filepath.Base(root)}
	err = filepath.WalkDir(root, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() || filepath.Ext(path) != ".md" {
			return nil
		}
		content, readErr := os.ReadFile(path)
		if readErr != nil {
			return readErr
		}
		relative, relativeErr := filepath.Rel(root, path)
		if relativeErr != nil {
			return relativeErr
		}
		selection.Files = append(selection.Files, BundleFile{Path: filepath.ToSlash(relative), Content: string(content)})
		return nil
	})
	if err != nil {
		return nil, err
	}
	return selection, nil
}

// Config holds user preferences persisted to disk between launches.
type Config struct {
	ElevenLabsAPIKey  string `json:"elevenLabsApiKey"`
	ElevenLabsVoiceID string `json:"elevenLabsVoiceId"`
	IgnoredFiles      string `json:"ignoredFiles"`
}

type SpeechAlignment struct {
	Characters                 []string  `json:"characters"`
	CharacterStartTimesSeconds []float64 `json:"characterStartTimesSeconds"`
	CharacterEndTimesSeconds   []float64 `json:"characterEndTimesSeconds"`
}

type SpeechResult struct {
	AudioBase64 string          `json:"audioBase64"`
	Alignment   SpeechAlignment `json:"alignment"`
}

func configPath() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "obviewus", "config.json"), nil
}

// GetConfig returns the saved user preferences, or a zero-value Config if none have been saved yet.
func (a *App) GetConfig() (*Config, error) {
	path, err := configPath()
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return &Config{}, nil
	}
	if err != nil {
		return nil, err
	}
	config := &Config{}
	if err := json.Unmarshal(data, config); err != nil {
		return nil, err
	}
	return config, nil
}

// SaveConfig persists the user preferences to disk.
func (a *App) SaveConfig(config Config) error {
	path, err := configPath()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(config, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o600)
}

type elevenLabsRequest struct {
	Text    string `json:"text"`
	ModelID string `json:"model_id"`
}

type elevenLabsResponse struct {
	AudioBase64 string `json:"audio_base64"`
	Alignment   struct {
		Characters                 []string  `json:"characters"`
		CharacterStartTimesSeconds []float64 `json:"character_start_times_seconds"`
		CharacterEndTimesSeconds   []float64 `json:"character_end_times_seconds"`
	} `json:"alignment"`
}

// SpeakText converts text to speech via the ElevenLabs API, keeping the API key on the
// Go side so it never reaches the frontend bundle. It returns base64-encoded MP3 audio
// plus character-level timing so the caller can highlight words as they play.
func (a *App) SpeakText(text string) (*SpeechResult, error) {
	config, err := a.GetConfig()
	if err != nil {
		return nil, err
	}
	if config.ElevenLabsAPIKey == "" {
		return nil, errors.New("add an ElevenLabs API key in Preferences to use this voice")
	}
	voiceID := config.ElevenLabsVoiceID
	if voiceID == "" {
		voiceID = defaultElevenLabsVoiceID
	}

	requestBody, err := json.Marshal(elevenLabsRequest{Text: text, ModelID: "eleven_multilingual_v2"})
	if err != nil {
		return nil, err
	}

	url := fmt.Sprintf("https://api.elevenlabs.io/v1/text-to-speech/%s/with-timestamps", voiceID)
	request, err := http.NewRequestWithContext(a.ctx, http.MethodPost, url, bytes.NewReader(requestBody))
	if err != nil {
		return nil, err
	}
	request.Header.Set("xi-api-key", config.ElevenLabsAPIKey)
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Accept", "application/json")

	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()

	responseBody, err := io.ReadAll(response.Body)
	if err != nil {
		return nil, err
	}
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("ElevenLabs request failed (%d): %s", response.StatusCode, string(responseBody))
	}

	var parsed elevenLabsResponse
	if err := json.Unmarshal(responseBody, &parsed); err != nil {
		return nil, err
	}

	return &SpeechResult{
		AudioBase64: parsed.AudioBase64,
		Alignment: SpeechAlignment{
			Characters:                 parsed.Alignment.Characters,
			CharacterStartTimesSeconds: parsed.Alignment.CharacterStartTimesSeconds,
			CharacterEndTimesSeconds:   parsed.Alignment.CharacterEndTimesSeconds,
		},
	}, nil
}
