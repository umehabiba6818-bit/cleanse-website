'use client'

import { useEffect, useState } from 'react'

export function Greeting() {
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    setName(sessionStorage.getItem('cleanse-applied-name'))
  }, [])
  return <>{name ? `Application received, ${name}!` : 'Application received!'}</>
}
