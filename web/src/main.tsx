import { render } from 'preact'
import { App } from './app.tsx'
import { viewer } from './state.ts'
import './index.css'

const root = document.getElementById('app')
if (!root) throw new Error('index.html has no element #app')
render(<App viewer={viewer} />, root)
viewer.load()
