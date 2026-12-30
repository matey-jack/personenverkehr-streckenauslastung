import { render } from 'preact'
import { App } from './app.tsx'
import { showNetwork } from './state.ts'
import './index.css'

const root = document.getElementById('app')
if (!root) throw new Error('index.html has no element #app')
render(<App />, root)
showNetwork('regional')
