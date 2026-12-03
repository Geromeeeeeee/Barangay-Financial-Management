import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/theme.css'
import './index.css'
import App from './App.jsx'
import './styles/modal_theme.css'

document.documentElement.setAttribute(
    'data-theme',
    localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
);

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App />
    </StrictMode>,
)