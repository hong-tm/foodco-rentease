import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'
import fc from 'fast-check'

import {
  changePasswordFormSchema,
  resetPasswordFormSchema,
  signinFormSchema,
  signupformSchema,
} from '../lib/sharedType.js'

type History = { password: string; confirm: string | null }

const SPECIAL = "$&+,:;=?@#|'<>.^*()%!-"
const POOL = [
  ...'abmz',
  ...'ABMZ',
  ...'0579',
  ...SPECIAL,
  ...'_~ /\\"[]{}`',
  'é',
  'À',
  '😀',
  '\n',
]

const pooled = fc.array(fc.constantFrom(...POOL), { maxLength: 40 }).map(
  (chars) => chars.join(''),
  (value) => {
    if (typeof value !== 'string') throw new Error('not a string')
    const chars = [...value]
    if (!chars.every((char) => POOL.includes(char)))
      throw new Error('a character outside the pool')
    return chars
  },
)
const password = fc.oneof(
  { weight: 4, arbitrary: pooled },
  { weight: 1, arbitrary: fc.string({ unit: 'binary', maxLength: 40 }) },
)
const arbitrary: fc.Arbitrary<History> = fc.record({
  password,
  confirm: fc.option(password, { nil: null }),
})

const MESSAGE = {
  short: 'Password must have 8 characters or more',
  long: 'Password must have 32 characters or less',
  upper: 'At least one uppercase character',
  lower: 'At least one lowercase character',
  digit: 'At least one digit',
  special: 'At least one special character',
  mismatch: 'Passwords do not match',
} as const

const has = (p: string, test: (char: string) => boolean) => [...p].some(test)
const isUpper = (char: string) => char >= 'A' && char <= 'Z'
const isLower = (char: string) => char >= 'a' && char <= 'z'
const isDigit = (char: string) => char >= '0' && char <= '9'
const isSpecial = (char: string) => SPECIAL.includes(char)

function broken(p: string, length: number): Array<string> {
  const messages: Array<string> = []
  if (length < 8) messages.push(MESSAGE.short)
  if (length > 32) messages.push(MESSAGE.long)
  if (!has(p, isUpper)) messages.push(MESSAGE.upper)
  if (!has(p, isLower)) messages.push(MESSAGE.lower)
  if (!has(p, isDigit)) messages.push(MESSAGE.digit)
  if (!has(p, isSpecial)) messages.push(MESSAGE.special)
  return messages.sort()
}

type Expected = {
  reasons: Array<Array<string>>
  confirmMessages: Array<string>
  signInAccepts: boolean
}

function model(plan: History): Expected {
  const p = plan.password
  const q = plan.confirm ?? p
  const counts = [...new Set([p.length, [...p].length])]
  const reasons = counts.map((length) => broken(p, length))
  return {
    reasons: reasons.filter(
      (r, i) => reasons.findIndex((s) => s.join('\0') === r.join('\0')) === i,
    ),
    confirmMessages: q === p ? [] : [MESSAGE.mismatch],
    signInAccepts: p.length > 0,
  }
}

const STATES = [
  'below min',
  'at min',
  'at max',
  'above max',
  'only upper missing',
  'only lower missing',
  'only digit missing',
  'only special missing',
  'empty',
  'confirm differs, valid',
  'confirm differs, invalid',
] as const

function reached(plan: History): Array<string> {
  const p = plan.password
  const q = plan.confirm ?? p
  const units = p.length
  const ascii = units === [...p].length
  const content = broken(p, 16)
  const states: Array<string> = []
  if (ascii && units === 7 && content.length === 0) states.push('below min')
  if (ascii && units === 8 && content.length === 0) states.push('at min')
  if (ascii && units === 32 && content.length === 0) states.push('at max')
  if (ascii && units === 33 && content.length === 0) states.push('above max')
  if (ascii && units >= 8 && units <= 32 && content.length === 1) {
    const only = content[0]
    if (only === MESSAGE.upper) states.push('only upper missing')
    if (only === MESSAGE.lower) states.push('only lower missing')
    if (only === MESSAGE.digit) states.push('only digit missing')
    if (only === MESSAGE.special) states.push('only special missing')
  }
  if (units === 0) states.push('empty')
  if (q !== p && broken(p, units).length === 0)
    states.push('confirm differs, valid')
  if (q !== p && broken(p, units).length > 0)
    states.push('confirm differs, invalid')
  if (units !== [...p].length) states.push('length counts differ')
  if (broken(p, units).length === 0) states.push('accepted')
  return states
}

type FormName = 'signup' | 'reset' | 'change'
const SET_FORMS: ReadonlyArray<FormName> = ['signup', 'reset', 'change']

function parseSet(form: FormName, password: string, confirmPassword: string) {
  if (form === 'signup')
    return signupformSchema.safeParse({
      name: 'Ann Lee',
      email: 'ann@example.com',
      password,
      confirmPassword,
      token: 'token',
    })
  if (form === 'reset')
    return resetPasswordFormSchema.safeParse({ password, confirmPassword })
  return changePasswordFormSchema.safeParse({
    currentPassword: 'Oldpass1!',
    password,
    confirmPassword,
  })
}

type Parsed = {
  success: boolean
  error?: { issues: Array<{ path: Array<PropertyKey>; message: string }> }
}

const messagesOn = (result: Parsed, field: string) =>
  (result.error?.issues ?? [])
    .filter((issue) => issue.path[0] === field)
    .map((issue) => issue.message)
    .sort()

type SetObservation = {
  threw: boolean
  accepted: boolean | null
  reasons: Array<string>
  confirmMessages: Array<string>
}

function driver(
  plan: History,
  observe: (checkpoint: string, value: unknown) => void,
): void {
  const p = plan.password
  const q = plan.confirm ?? p
  for (const form of SET_FORMS) {
    const value: SetObservation = {
      threw: false,
      accepted: null,
      reasons: [],
      confirmMessages: [],
    }
    try {
      const own = parseSet(form, p, p)
      value.accepted = own.success
      value.reasons = messagesOn(own, 'password')
      value.confirmMessages = messagesOn(
        parseSet(form, p, q),
        'confirmPassword',
      )
    } catch (error) {
      value.threw = true
      value.reasons = [String(error)]
    }
    observe(form, value)
  }
  try {
    const result = signinFormSchema.safeParse({
      email: 'ann@example.com',
      password: p,
      rememberMe: false,
      token: 'token',
    })
    observe('signin', { threw: false, accepted: result.success })
  } catch (error) {
    observe('signin', { threw: true, accepted: null, error: String(error) })
  }
}

const valueAt = (trace: ReadonlyArray<Observation>, checkpoint: string) =>
  trace.find((o) => o.checkpoint === checkpoint)?.value

function eachSetForm(
  trace: ReadonlyArray<Observation>,
  judge: (form: FormName, value: SetObservation) => Verdict | undefined,
): Verdict {
  for (const form of SET_FORMS) {
    const verdict = judge(form, valueAt(trace, form) as SetObservation)
    if (verdict) return verdict
  }
  return pass
}

const POLICY = 'set forms share one policy'
const SIGN_IN = 'sign-in accepts every typed password'
const CONFIRM = 'confirmation reports exactly a mismatch'
const REASONS = 'each rejection names exactly the broken clauses'
const NO_THROW = 'parsing never throws'

const base = (password: string) => (): History => ({ password, confirm: null })
const constructed = [
  { name: 'below min', enters: ['below min'], build: base('Abcd1!x') },
  { name: 'at min', enters: ['at min'], build: base('Abcd1!xy') },
  {
    name: 'at max',
    enters: ['at max'],
    build: base('Abcd1!' + 'x'.repeat(26)),
  },
  {
    name: 'above max',
    enters: ['above max'],
    build: base('Abcd1!' + 'x'.repeat(27)),
  },
  {
    name: 'only upper missing',
    enters: ['only upper missing'],
    build: base('abcdefg1!'),
  },
  {
    name: 'only lower missing',
    enters: ['only lower missing'],
    build: base('ABCDEFG1!'),
  },
  {
    name: 'only digit missing',
    enters: ['only digit missing'],
    build: base('Abcdefgh!'),
  },
  {
    name: 'only special missing',
    enters: ['only special missing'],
    build: base('Abcdefg1_'),
  },
  { name: 'empty', enters: ['empty'], build: base('') },
  {
    name: 'confirm differs, valid',
    enters: ['confirm differs, valid'],
    build: (): History => ({ password: 'Abcdef1!', confirm: 'Abcdef1?' }),
  },
  {
    name: 'confirm differs, invalid',
    enters: ['confirm differs, invalid'],
    build: (): History => ({ password: 'abc', confirm: 'abd' }),
  },
]

const histories = {
  arbitrary,
  states: STATES,
  measured: ['length counts differ', 'accepted'],
  runs: 100,
  fixedSeeds: [20261211],
  constructed,
}

const replaceAt = (
  trace: ReadonlyArray<Observation>,
  checkpoint: string,
  change: (value: any) => unknown,
) =>
  trace.map((o) =>
    o.checkpoint === checkpoint ? { ...o, value: change(o.value) } : o,
  )

oracleProperty({
  id: 'password-policy',
  owns: [
    'lib/sharedType.ts#newPasswordSchema',
    'lib/sharedType.ts#signupformSchema',
    'lib/sharedType.ts#resetPasswordFormSchema',
    'lib/sharedType.ts#changePasswordFormSchema',
  ],
  law: {
    statement:
      "For every string p, sign-up, reset and change accept p as the new password, with a matching confirmation, exactly when p is 8 to 32 characters long and holds an ASCII uppercase letter, an ASCII lowercase letter, a digit and one of $&+,:;=?@#|'<>.^*()%!-.",
    authority:
      'The sign-up schema in lib/sharedType.ts (commit 43877f4, "add more regex to password"); Decision by YiHong (GitHub hong-tm), 2026-12-11: reset and change follow the sign-up policy.',
    limits:
      'Length in UTF-16 units or code points is not decided: either count is accepted where they disagree across a bound. Which symbols count as special is not decided beyond the sign-up list. Lone surrogates are not generated.',
  },
  histories,
  model,
  reached,
  driver,
  check: (_plan, trace, expected) =>
    eachSetForm(trace, (form, value) => {
      const allowed = expected.reasons.map((r) => r.length === 0)
      return allowed.includes(value.accepted as boolean)
        ? undefined
        : violation(
            form,
            `${form} acceptance differs from the policy`,
            POLICY,
            {
              actual: value.accepted,
              expected: allowed,
            },
          )
    }),
  calibrations: [
    {
      name: 'sign-up rejects a valid password',
      law: POLICY,
      history: { constructed: 'at min' },
      corrupt: (trace) =>
        replaceAt(trace, 'signup', (v) => ({ ...v, accepted: false })),
    },
  ],
})

oracleProperty({
  id: 'password-sign-in',
  owns: ['lib/sharedType.ts#signinFormSchema'],
  law: {
    statement:
      'For every string p, the sign-in form accepts p exactly when p is non-empty, so every password a set form accepts signs in.',
    authority:
      '"Your password has been reset. You can now sign in." (fc-front ResetPasswordPage.tsx, ChangePasswordPage.tsx); Decision by YiHong (GitHub hong-tm), 2026-12-11: sign-in checks only that a password was typed.',
    limits:
      'Email, rememberMe and token hold fixed valid values. The auth server is not driven.',
  },
  histories,
  model,
  reached,
  driver,
  check: (_plan, trace, expected) =>
    differs(
      'signin',
      SIGN_IN,
      (valueAt(trace, 'signin') as { accepted: boolean | null }).accepted,
      expected.signInAccepts,
    ) ?? pass,
  calibrations: [
    {
      name: 'sign-in refuses a password sign-up accepted',
      law: SIGN_IN,
      history: { constructed: 'at min' },
      corrupt: (trace) =>
        replaceAt(trace, 'signin', (v) => ({ ...v, accepted: false })),
    },
  ],
})

oracleProperty({
  id: 'password-confirmation',
  owns: [
    'lib/sharedType.ts#signupformSchema',
    'lib/sharedType.ts#resetPasswordFormSchema',
    'lib/sharedType.ts#changePasswordFormSchema',
  ],
  law: {
    statement:
      'For every pair p, q, each set form reports "Passwords do not match" on confirmPassword exactly when q !== p, whether or not p meets the policy.',
    authority:
      'The refine on signupformSchema, resetPasswordFormSchema and changePasswordFormSchema in lib/sharedType.ts.',
    limits: 'Lone surrogates are not generated.',
  },
  histories,
  model,
  reached,
  driver,
  check: (_plan, trace, expected) =>
    eachSetForm(trace, (form, value) =>
      differs(form, CONFIRM, value.confirmMessages, expected.confirmMessages),
    ),
  calibrations: [
    {
      name: 'a mismatch goes unreported',
      law: CONFIRM,
      history: { constructed: 'confirm differs, valid' },
      corrupt: (trace) =>
        replaceAt(trace, 'reset', (v) => ({ ...v, confirmMessages: [] })),
    },
  ],
})

oracleProperty({
  id: 'password-reasons',
  owns: [
    'lib/sharedType.ts#newPasswordSchema',
    'lib/sharedType.ts#signupformSchema',
    'lib/sharedType.ts#resetPasswordFormSchema',
    'lib/sharedType.ts#changePasswordFormSchema',
  ],
  law: {
    statement:
      "For every string p, the messages on a set form's password field are exactly one per policy clause that p breaks, in any order.",
    authority:
      "Each rule's own message in signupformSchema, lib/sharedType.ts.",
    limits:
      "Length in UTF-16 units or code points is not decided: either count's messages are accepted where they disagree across a bound.",
  },
  histories,
  model,
  reached,
  driver,
  check: (_plan, trace, expected) =>
    eachSetForm(trace, (form, value) =>
      expected.reasons.some(
        (r) => differs(form, REASONS, value.reasons, r) === undefined,
      )
        ? undefined
        : violation(
            form,
            `${form} names other clauses than p breaks`,
            REASONS,
            {
              actual: value.reasons,
              expected: expected.reasons,
            },
          ),
    ),
  calibrations: [
    {
      name: 'a short password loses its length message',
      law: REASONS,
      history: { constructed: 'below min' },
      corrupt: (trace) =>
        replaceAt(trace, 'change', (v) => ({ ...v, reasons: [] })),
    },
  ],
})

oracleProperty({
  id: 'password-no-throw',
  owns: [
    'lib/sharedType.ts#newPasswordSchema',
    'lib/sharedType.ts#signupformSchema',
    'lib/sharedType.ts#signinFormSchema',
    'lib/sharedType.ts#resetPasswordFormSchema',
    'lib/sharedType.ts#changePasswordFormSchema',
  ],
  law: {
    statement:
      'For every string p and q, safeParse on each of the four forms returns; it never throws.',
    authority: "safeParse's contract: it reports problems as issues.",
    limits: 'Lone surrogates are not generated.',
  },
  histories,
  model,
  reached,
  driver,
  check: (_plan, trace) => {
    for (const checkpoint of ['signup', 'reset', 'change', 'signin']) {
      const verdict = differs(
        checkpoint,
        NO_THROW,
        (valueAt(trace, checkpoint) as { threw: boolean }).threw,
        false,
      )
      if (verdict) return verdict
    }
    return pass
  },
  calibrations: [
    {
      name: 'sign-up throws',
      law: NO_THROW,
      history: { constructed: 'at min' },
      corrupt: (trace) =>
        replaceAt(trace, 'signup', (v) => ({ ...v, threw: true })),
    },
  ],
})
