import { auth } from '@/lib/auth'
import { toNextJsHandler } from 'better-auth/next-js'

const handlers = toNextJsHandler(auth)

function logServerError(method: string, request: Request, status: number) {
  console.error(JSON.stringify({
    event: 'auth_api_server_error',
    method,
    path: new URL(request.url).pathname,
    status,
  }))
}

async function observeAuthRequest<TRequest extends Request, TResponse extends Response>(
  method: string,
  handler: (request: TRequest) => Promise<TResponse>,
  request: TRequest,
) {
  try {
    const response = await handler(request)
    if (response.status >= 500) logServerError(method, request, response.status)
    return response
  } catch {
    logServerError(method, request, 500)
    throw new Error('Auth API request failed')
  }
}

export const GET = (request: Parameters<typeof handlers.GET>[0]) =>
  observeAuthRequest('GET', handlers.GET, request)

export const POST = (request: Parameters<typeof handlers.POST>[0]) =>
  observeAuthRequest('POST', handlers.POST, request)
