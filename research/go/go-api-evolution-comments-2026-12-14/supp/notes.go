// Package supp holds the lab's samples of comments that tools read:
// notes, suppression directives and generated-code markers.
package supp

// TODO(alice): accept a context so callers can cancel the cleanup.

// BUG(bob): Trim ignores Unicode spaces outside Latin-1.

// FIXME(carol) the colon after the uid is optional.

// TODO: a note without a uid.

// todo(dave): a lower-case marker.

// X(erin): a one-letter marker.

// Notes has a doc comment of its own; each candidate note above is a
// separate comment group, set off by a blank line.
var Notes = 1

// NoteInBody holds a note inside a function body.
func NoteInBody() {
	// TODO(frank): a note inside a function body.
}
