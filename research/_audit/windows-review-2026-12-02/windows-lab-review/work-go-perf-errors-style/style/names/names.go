package names

import (
	"errors"
	"net/http"
)

const MAX_RETRIES = 3

var userId = 1

type HttpClient struct {
	baseUrl string
}

func (c *HttpClient) Url() string { return c.baseUrl }

func (this *HttpClient) Do() error { return nil }

func (self *HttpClient) Close() error { return nil }

type Handler struct{}

func (h Handler) ServeHttp(w http.ResponseWriter, r *http.Request) {}

var NotFound = errors.New("Not found.")

func use() int { return userId + MAX_RETRIES }