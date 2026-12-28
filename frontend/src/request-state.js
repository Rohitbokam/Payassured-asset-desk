// Keep the response tied to the request that produced it, including refreshes.
export function currentRequest(paths, version) {
  return JSON.stringify([paths, version])
}

export function visibleState(state, key) {
  return state.key === key ? state : { loading: true }
}
