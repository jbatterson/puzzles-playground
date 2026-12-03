import React from 'react'

export function InstructionsTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="title gi-title">{children}</h1>
}

export function InstructionsBody({ children }: { children: React.ReactNode }) {
  return <div className="gi-body">{children}</div>
}

export function InstructionsIcon({ children }: { children: React.ReactNode }) {
  return <div className="gi-icon">{children}</div>
}

export function InstructionsActions({ children }: { children: React.ReactNode }) {
  return <div className="gi-actions">{children}</div>
}
