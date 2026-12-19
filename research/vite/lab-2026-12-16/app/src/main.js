import { chunk } from 'lodash-es'
import small from './small.svg'
import big from './big.bin?url'
import styles from './card.module.css'
import './global.css'
console.log(chunk([1, 2, 3, 4], 2), small, big, styles.card, import.meta.env.BASE_URL)
document.getElementById('app').onclick = async () => {
  const { page } = await import('./page.js')
  page()
}
