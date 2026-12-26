import { useState, type FormEvent } from 'react'
import { Turnstile } from '@marsidev/react-turnstile'
import { Link, useNavigate } from '@tanstack/react-router'
import { LoaderCircleIcon } from 'lucide-react'

import { BackgroundLines } from '@/components/ui/background-lines'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/ui/passwod-input'
import { Separator } from '@/components/ui/separator'
import { toast } from '@/components/ui/toast'
import { FishSymbolIcon } from '@/components/fish-symbol'
import { ModeToggle } from '@/components/mode-toggle'

import { FeedbackButton } from '../feedback/components/FeedbackButton'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateSignIn(email: string, password: string) {
  const errors: { email?: string; password?: string } = {}
  if (!EMAIL_RE.test(email.trim())) {
    errors.email = 'Invalid email address'
  }
  if (password.length < 8) {
    errors.password = 'Password must have 8 characters or more'
  } else if (password.length > 32) {
    errors.password = 'Password must have 32 characters or less'
  } else if (!/[A-Z]/.test(password)) {
    errors.password = 'At least one uppercase character'
  } else if (!/[a-z]/.test(password)) {
    errors.password = 'At least one lowercase character'
  } else if (!/\d/.test(password)) {
    errors.password = 'At least one digit'
  } else if (!/[$&+,:;=?@#|'<>.^*()%!-]/.test(password)) {
    errors.password = 'At least one special character'
  }
  return errors
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path
        fill="#FFC107"
        d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"
      />
      <path
        fill="#FF3D00"
        d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"
      />
      <path
        fill="#1976D2"
        d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"
      />
    </svg>
  )
}

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 496 512"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M165.9 397.4c0 2-2.3 3.6-5.2 3.6-3.3.3-5.6-1.3-5.6-3.6 0-2 2.3-3.6 5.2-3.6 3-.3 5.6 1.3 5.6 3.6zm-31.1-4.5c-.7 2 1.3 4.3 4.3 4.9 2.6 1 5.6 0 6.2-2s-1.3-4.3-4.3-5.2c-2.6-.7-5.5.3-6.2 2.3zm44.2-1.7c-2.9.7-4.9 2.6-4.6 4.9.3 2 2.9 3.3 5.9 2.6 2.9-.7 4.9-2.6 4.6-4.6-.3-1.9-3-3.2-5.9-2.9zM244.8 8C106.1 8 0 113.3 0 252c0 110.9 69.8 205.8 169.5 239.2 12.8 2.3 17.3-5.6 17.3-12.1 0-6.2-.3-40.4-.3-61.4 0 0-70 15-84.7-29.8 0 0-11.4-29.1-27.8-36.6 0 0-22.9-15.7 1.6-15.4 0 0 24.9 2 38.6 25.8 21.9 38.6 58.6 27.5 72.9 20.9 2.3-16 8.8-27.1 16-33.7-55.9-6.2-112.3-14.3-112.3-110.5 0-27.5 7.6-41.3 23.6-58.9-2.6-6.5-11.1-33.3 2.6-67.9 20.9-6.5 69 27 69 27 20-5.6 41.5-8.5 62.8-8.5s42.8 2.9 62.8 8.5c0 0 48.1-33.6 69-27 13.7 34.7 5.2 61.4 2.6 67.9 16 17.7 25.8 31.5 25.8 58.9 0 96.5-58.9 104.2-114.8 110.5 9.2 7.9 17 22.9 17 46.4 0 33.7-.3 75.4-.3 83.6 0 6.5 4.6 14.4 17.3 12.1C428.2 457.8 496 362.9 496 252 496 113.3 383.5 8 244.8 8zM97.2 352.9c-1.3 1-1 3.3.7 5.2 1.6 1.6 3.9 2.3 5.2 1 1.3-1 1-3.3-.7-5.2-1.6-1.6-3.9-2.3-5.2-1zm-10.8-8.1c-.7 1.3.3 2.9 2.3 3.9 1.6 1 3.6.7 4.3-.7.7-1.3-.3-2.9-2.3-3.9-2-.6-3.6-.3-4.3.7zm32.4 35.6c-1.6 1.3-1 4.3 1.3 6.2 2.3 2.3 5.2 2.6 6.5 1 1.3-1.3.7-4.3-1.3-6.2-2.2-2.3-5.2-2.6-6.5-1zm-11.4-14.7c-1.6 1-1.6 3.6 0 5.9 1.6 2.3 4.3 3.3 5.6 2.3 1.6-1.3 1.6-3.9 0-6.2-1.4-2.3-4-3.3-5.6-2z" />
    </svg>
  )
}

export default function SignInPage() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [token, setToken] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {},
  )
  const [pending, setPending] = useState(false)
  const [pendingGoogle, setPendingGoogle] = useState(false)
  const [pendingGithub, setPendingGithub] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = validateSignIn(email, password)
    setErrors(nextErrors)
    if (nextErrors.email || nextErrors.password) return

    setPending(true)
    const { authClient } = await import('@/lib/auth-client')
    await authClient.signIn.email({
      email,
      password,
      rememberMe,
      fetchOptions: {
        onRequest: () => {
          setPending(true)
        },
        onSuccess: () => {
          setEmail('')
          setPassword('')
          setRememberMe(false)
          setToken('')
          toast.success(`Welcome, ${email}!`)
          navigate({ to: '/dashboard', replace: true })
        },
        onError: async (ctx) => {
          toast.error(ctx.error.message ?? 'An error occurred')
          setPending(false)
        },
        headers: {
          'x-captcha-response': token,
        },
      },
    })
    setPending(false)
  }

  async function handlerSignInGoogle() {
    const { authClient } = await import('@/lib/auth-client')
    await authClient.signIn.social({
      provider: 'google',
      callbackURL: '/dashboard',
      errorCallbackURL: '/',
      fetchOptions: {
        onRequest: () => {
          setPendingGoogle(true)
        },
        onError: async (ctx) => {
          toast.error(ctx.error.message)
          setPendingGoogle(false)
        },
      },
    })
  }

  async function handlerSignInGithub() {
    const { authClient } = await import('@/lib/auth-client')
    await authClient.signIn.social({
      provider: 'github',
      callbackURL: '/dashboard',
      errorCallbackURL: '/',
      fetchOptions: {
        onRequest: () => {
          setPendingGithub(true)
        },
        onError: async (ctx) => {
          toast.error(ctx.error.message)
          setPendingGithub(false)
        },
      },
    })
  }

  return (
    <div className="flex h-screen w-full items-center justify-center px-4">
      <BackgroundLines className="z-15 flex h-full w-full flex-col items-center justify-center px-4">
        <Card className="z-10 mx-auto w-full max-w-md">
          <CardHeader className="text-center">
            <div className="auth-logo-enter flex w-full items-center justify-center">
              <FishSymbolIcon />
            </div>
            <CardTitle className="text-2xl">
              Welcome to FoodCo-RentEase
            </CardTitle>
            <CardDescription>
              Your Ultimate Stall Management Tool
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} noValidate className="space-y-8">
              <div className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="email" className="select-none">
                    Email
                  </Label>
                  <Input
                    id="email"
                    name="email"
                    placeholder="johndoe@mail.com"
                    type="email"
                    autoComplete="email"
                    value={email}
                    aria-invalid={Boolean(errors.email)}
                    onChange={(event) => {
                      setEmail(event.target.value)
                      if (errors.email) {
                        setErrors((prev) => ({ ...prev, email: undefined }))
                      }
                    }}
                  />
                  {errors.email ? (
                    <p className="text-destructive text-sm">{errors.email}</p>
                  ) : null}
                </div>
                <div className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="select-none">
                      Password
                    </Label>
                    <Link
                      to="/forget-password"
                      className="ml-auto inline-block text-sm underline"
                    >
                      Forgot your password?
                    </Link>
                  </div>
                  <PasswordInput
                    id="password"
                    name="password"
                    placeholder="******"
                    autoComplete="current-password"
                    value={password}
                    aria-invalid={Boolean(errors.password)}
                    onChange={(event) => {
                      setPassword(event.target.value)
                      if (errors.password) {
                        setErrors((prev) => ({ ...prev, password: undefined }))
                      }
                    }}
                  />
                  {errors.password ? (
                    <p className="text-destructive text-sm">
                      {errors.password}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <Checkbox
                    id="remember"
                    checked={rememberMe}
                    onCheckedChange={(checked) =>
                      setRememberMe(checked === true)
                    }
                  />
                  <Label htmlFor="remember">Remember me</Label>
                </div>

                <Turnstile
                  className="cf-turnstile"
                  siteKey="0x4AAAAAAA17oVW-tvHSVIXI"
                  options={{
                    theme: 'auto',
                  }}
                  onSuccess={(nextToken) => {
                    setToken(nextToken)
                  }}
                  onError={() => toast.warning('Turnstile error')}
                />

                <input type="hidden" name="token" value={token} />

                <Button type="submit" className="w-full" disabled={pending}>
                  {pending ? (
                    <>
                      Login
                      <LoaderCircleIcon className="mr-2 h-4 w-4 animate-spin" />
                    </>
                  ) : (
                    'Login'
                  )}
                </Button>
              </div>
            </form>
            <div className="mt-4 grid gap-4 text-center text-sm select-none">
              <Separator />
              <Button
                variant="outline"
                className="flex w-full items-center justify-center gap-3 px-4 py-2"
                onClick={handlerSignInGoogle}
                disabled={pendingGoogle}
              >
                {pendingGoogle ? (
                  <>
                    <GoogleIcon className="size-4 shrink-0" />
                    <span>Continue with Google</span>
                    <LoaderCircleIcon className="h-4 w-4 animate-spin" />
                  </>
                ) : (
                  <>
                    <GoogleIcon className="size-4 shrink-0" />
                    <span>Continue with Google</span>
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                className="flex w-full items-center justify-center gap-3 px-4 py-2"
                onClick={handlerSignInGithub}
                disabled={pendingGithub}
              >
                {pendingGithub ? (
                  <>
                    <GitHubIcon className="size-4 shrink-0" />
                    <span>Continue with Github</span>
                    <LoaderCircleIcon className="h-4 w-4 animate-spin" />
                  </>
                ) : (
                  <>
                    <GitHubIcon className="size-4 shrink-0" />
                    <span>Continue with Github</span>
                  </>
                )}
              </Button>
              <FeedbackButton />
            </div>
            <div className="mt-4 text-center text-sm select-none">
              Don&apos;t have an account?{' '}
              <Link to="/signup" className="underline">
                Sign up
              </Link>
            </div>
          </CardContent>
          <div className="item-center flex justify-center p-2">
            <ModeToggle />
          </div>
        </Card>
      </BackgroundLines>
    </div>
  )
}
