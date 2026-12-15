package repositories

import (
	"testing"

	"example.com/layershop/models"
)

func TestInsert(t *testing.T) {
	r := &OrderRepo{}
	if o := r.Insert(models.Order{SKU: "pen"}); o.ID != 1 {
		t.Fatal(o.ID)
	}
}
