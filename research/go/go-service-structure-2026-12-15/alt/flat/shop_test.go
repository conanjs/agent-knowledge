package shop

import "testing"

func TestOrdersReachIntoInventory(t *testing.T) {
	placeOrder("pen", 15) // 15 of 10 pens: take would have refused
	t.Logf(`after placeOrder("pen", 15): stock["pen"] = %d`, stock["pen"])
	if stock["pen"] != -5 {
		t.Fatal("expected the unchecked write to go through")
	}
}

func TestTake(t *testing.T) {
	stock["book"] = 1
	if err := take("book", 2); err != errOutOfStock {
		t.Fatal(err)
	}
}

func TestAuthorize(t *testing.T) {
	if authorize(1500) != errDeclined {
		t.Fatal("want declined")
	}
}
