/** Український мобільний номер: +380 та 9 цифр абонента (без «0» після коду країни). */

const UA_NATIONAL_LEN = 9

export function formatUaPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 0) {
    return ''
  }
  let rest = digits
  if (rest.startsWith('380')) {
    rest = rest.slice(3)
  } else if (rest.startsWith('0')) {
    rest = rest.slice(1)
  }
  if (rest.length > UA_NATIONAL_LEN) {
    rest = rest.slice(0, UA_NATIONAL_LEN)
  }
  return `+380${rest}`
}

export function isCompleteUaPhone(value: string): boolean {
  return /^\+380\d{9}$/.test(value)
}
