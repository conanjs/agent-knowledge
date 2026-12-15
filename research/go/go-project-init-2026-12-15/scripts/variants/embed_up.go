package dbmigrate

import "embed"

// A package two levels below the module root tries to embed the root's
// migrations folder.
//
//go:embed ../../../migrations/*.sql
var files embed.FS
