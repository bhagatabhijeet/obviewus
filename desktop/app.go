package main

import (
	"context"
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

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
