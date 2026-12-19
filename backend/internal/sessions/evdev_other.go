//go:build !linux

package sessions

type evdevCounter struct{}

func startEvdevCounter() *evdevCounter    { return nil }
func (c *evdevCounter) drain() (int, int) { return 0, 0 }
func (c *evdevCounter) stop()             {}
