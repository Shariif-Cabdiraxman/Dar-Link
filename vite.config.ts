import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
export default defineConfig({plugins:[react(),tailwind()],server:{host:'127.0.0.1',proxy:{'/api':{target:'http://127.0.0.1:'+(process.env.DAR_API_PORT??'3001')}}},resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}}})
