#include <stddef.h>
#include <stdint.h>
typedef int (*LineHandler)(const uint8_t *bytes, size_t length, void *context);
int scan_session(const char *path, int compressed, int64_t start, int64_t *offset, LineHandler visit, void *context);
