// An integration test is a separate crate: here `orders` is the one copy that
// testkit also links, so the types agree.
#[test]
fn testkit_ids_work_with_orders() {
    let id: orders::OrderId = testkit::sample_id();
    assert_eq!(orders::next(&id), orders::OrderId(8));
}
