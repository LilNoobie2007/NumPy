import { useEffect } from 'react'
import { motion, useSpring, useTransform } from 'framer-motion'

export function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toLocaleString('en-IN'),
  className = '',
}: {
  value: number
  format?: (n: number) => string
  className?: string
}) {
  const spring = useSpring(value, { stiffness: 220, damping: 28, mass: 0.7 })
  const display = useTransform(spring, (latest) => format(latest))

  useEffect(() => {
    spring.set(value)
  }, [spring, value])

  return <motion.span className={`num ${className}`}>{display}</motion.span>
}