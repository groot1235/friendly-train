// Never expose SDK response bodies, request headers, SQL or workspace data.
export function dispatchFailure(error: unknown) {
  const status =
    error && typeof error === "object" && "status" in error
      ? error.status
      : undefined;
  // The SDK can fail while minting an optional public token after creating a run.
  if (
    error instanceof Error &&
    /^Resource run_\w+ was already created,/.test(error.message)
  )
    return "Research was accepted. Refresh the campaign before trying again.";
  switch (status) {
    case 401:
    case 403:
      return "Trigger.dev rejected access. Ask an administrator to verify the server key and project permissions.";
    case 404:
      return "Research task not found. Check the Trigger.dev project and deployed worker version.";
    case 400:
    case 422:
      return "Trigger.dev rejected the research request. Check the task configuration.";
    case 429:
      return "The research queue is rate limited. Wait a minute before retrying.";
    default:
      return "Could not confirm the research request. Check Trigger.dev Runs before retrying.";
  }
}
