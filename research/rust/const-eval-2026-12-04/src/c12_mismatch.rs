// Expected: compile error E0308, a Matrix<2, 3> cannot multiply a Matrix<2, 3>.
struct Matrix<const R: usize, const C: usize>([[i32; C]; R]);
impl<const R: usize, const C: usize> Matrix<R, C> {
    fn mul<const K: usize>(self, _rhs: Matrix<C, K>) -> Matrix<R, K> { Matrix([[0; K]; R]) }
}
fn main() {
    let a = Matrix([[1, 2, 3], [4, 5, 6]]);
    let b = Matrix([[1, 2, 3], [4, 5, 6]]);
    let _ = a.mul(b);
}
