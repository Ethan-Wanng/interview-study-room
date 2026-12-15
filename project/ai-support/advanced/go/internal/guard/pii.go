package guard

import "regexp"

var phoneRe = regexp.MustCompile(`(1[3-9]\d)\d{4}(\d{4})`)

func MaskPII(s string) (string, bool) {
	if !phoneRe.MatchString(s) {
		return s, false
	}
	return phoneRe.ReplaceAllString(s, "$1****$2"), true
}
