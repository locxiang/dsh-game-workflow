/** Error type shared by the workflow domain, the HTTP route and the DSH tool. */
export class WorkflowError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'WorkflowError'
    this.code = code
  }
}