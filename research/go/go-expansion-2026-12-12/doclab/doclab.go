package doclab

import "fmt"

// Add returns the sum of a and b.
//
// Legacy Heading
//
//   * bullet one
//   * bullet two
//
//   1) numbered one
//   2) numbered two
func Add(a, b int) int { return a + b }

func helperHidden() int { return 7 }

func PrintSum(a, b int) { fmt.Println(Add(a, b)) }
