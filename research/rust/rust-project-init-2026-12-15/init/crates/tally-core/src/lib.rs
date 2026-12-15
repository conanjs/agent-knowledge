//! Counts the words of a text. All logic lives here, so tests and other
//! binaries can call it; `tally-cli` only parses arguments and prints.

use serde::Serialize;

/// Word statistics of one text.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct Summary {
    pub words: usize,
    pub longest: String,
}

/// Why a text could not be summarized.
#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum TallyError {
    #[error("the text has no words")]
    Empty,
}

/// Counts the words of `text` and finds the longest one.
///
/// # Errors
/// Returns [`TallyError::Empty`] when `text` holds no word.
pub fn summarize(text: &str) -> Result<Summary, TallyError> {
    let words: Vec<&str> = text.split_whitespace().collect();
    let longest = words
        .iter()
        .copied()
        .max_by_key(|w| w.chars().count())
        .ok_or(TallyError::Empty)?;
    Ok(Summary {
        words: words.len(),
        longest: longest.to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_text_is_an_error() {
        assert_eq!(summarize("  \n"), Err(TallyError::Empty));
    }
}
