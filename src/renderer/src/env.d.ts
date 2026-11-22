/// <reference types="vite/client" />
import type { Api } from '../../preload'

declare global {
  interface Window {
    api: Api
  }
  namespace JSX {
    type Element = import('react').JSX.Element
  }
}

export {}
