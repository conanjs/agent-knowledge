use tally_core::{Summary, summarize};

#[test]
fn counts_words_and_finds_the_longest() {
    let expected = Summary {
        words: 3,
        longest: "structure".to_owned(),
    };
    assert_eq!(summarize("a project structure"), Ok(expected));
}
