// No-op stand-in for Next's virtual `server-only` package. Next resolves it
// through its own bundler; plain Node cannot, so pure tests that import
// modules carrying the `server-only` guard get this empty module instead.
export {};