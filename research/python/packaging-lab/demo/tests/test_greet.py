from lab_greet import greet


def test_greet_names_the_distribution():
    assert greet("test") == "hello, test, from lab-greet 0.1.0"
