/**
 * 入口：与实验田 main.tsx 口径一致（不启用 StrictMode，避免 rAF 物理/动画 effect 双调用）。
 * 样式仅 @import "tailwindcss"（构建必需），无自造 CSS。
 */
import { createRoot } from 'react-dom/client';
import App from './app/App';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('missing #root container');
createRoot(container).render(<App />);
