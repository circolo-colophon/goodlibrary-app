import type { ReactNode } from 'react';
import type { Simbolo } from '../../dominio/emblemi';

/**
 * I simboli dei medaglioni, in una cornice di 64 x 64. Tutti a tratto, dello stesso spessore: colore
 * e spessore li dà `emblemi.css`. `pieno` è una parte riempita, senza contorno.
 */
export const DISEGNI: Record<Simbolo, ReactNode> = {
  mulino: (
    <>
      <path d="M26 54L29 30H35L38 54ZM22 54H42M29 30Q32 25 35 30M30 54V47H34V54" />
      <g transform="rotate(20 32 29)">
        <path d="M32 29V7M32 29H54M32 29V51M32 29H10M32 8H37V24H32M53 29V34H37V29M32 50H27V34H32M11 29V24H27V29" />
      </g>
      <circle cx="32" cy="29" r="2.2" className="pieno" />
    </>
  ),
  balena: (
    <>
      <path d="M54 28C58 41 48 50 33 50C17 50 8 47 8 38C8 28 17 24 27 24C40 24 43 36 50 36C54 36 55 32 54 28ZM54 28C50 28 47 25 47 21C51 20 54 22 55 25C56 22 59 20 62 22C62 26 58 28 54 28M8 40C16 44 24 43 30 40" />
      <circle cx="18" cy="34" r="1.8" className="pieno" />
      <path d="M22 19Q22 13 17 12M22 19Q22 13 27 12M22 19V11" />
    </>
  ),
  nave: (
    <>
      <path d="M9 40H52Q50 50 42 50H20Q11 50 9 40ZM52 40Q57 36 55 30M9 40Q6 36 9 32M31 40V10M19 14H43Q40 24 43 34H19Q22 24 19 14ZM31 10L36 7M20 45L16 55M28 45L24 55M36 45L32 55M44 45L40 55" />
      <path d="M8 57q4-3 8 0t8 0 8 0 8 0 8 0 8 0" />
    </>
  ),
  monte: (
    <>
      <path d="M8 54H56M12 54V48H52V54M17 48V42H47V48M22 42V36H42V42M27 36V30H37V36" />
      <path className="pieno" d="M32 8L34 15.5 41 18 34 20.5 32 28 30 20.5 23 18 30 15.5Z" />
      <path d="M14 16v5M11.5 18.5h5M50 16v5M47.5 18.5h5M11 30v4M9 32h4M53 30v4M51 32h4" />
    </>
  ),
  teschio: (
    <>
      <path d="M32 9C20 9 13 17 13 28C13 36 17 39 20 41V48H44V41C47 39 51 36 51 28C51 17 44 9 32 9ZM26 48V42M32 48V42M38 48V42M23 48V54H41V48" />
      <path
        className="pieno"
        d="M19 28a5.5 6 0 1 0 11 0a5.5 6 0 1 0-11 0M34 28a5.5 6 0 1 0 11 0a5.5 6 0 1 0-11 0M32 34L29.5 39H34.5Z"
      />
    </>
  ),
  ciliegie: (
    <>
      <circle cx="21" cy="44" r="9.5" />
      <circle cx="43" cy="47" r="9.5" />
      <path d="M21 34.5Q24 18 38 11Q40 26 43 37.5M38 11Q50 8 57 17Q46 25 38 11ZM40 12L52 16M15.5 43A5.5 5.5 0 0 1 20 38.5M37.5 46A5.5 5.5 0 0 1 42 41.5" />
    </>
  ),
  treno: (
    <>
      <circle cx="32" cy="28" r="14" />
      <circle cx="32" cy="28" r="9" />
      <circle cx="32" cy="28" r="3" className="pieno" />
      <path d="M27 14V7H37V14M16 28V46H48V28M12 46H52L56 54H8ZM20 46L16 54M28 46L26 54M36 46L38 54M44 46L48 54M32 46V54" />
      <circle cx="19.5" cy="41" r="2" />
      <circle cx="44.5" cy="41" r="2" />
    </>
  ),
  cappotto: (
    <>
      <path d="M25 9L16 14L8 42L15 44L19 32L16 56H48L45 32L49 44L56 42L48 14L39 9L32 17ZM32 17V56M25 9L21 19L32 28L43 19L39 9" />
      <path
        className="pieno"
        d="M35.5 34a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M35.5 41a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M35.5 48a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0"
      />
    </>
  ),
  scarabeo: (
    <>
      <path d="M32 26C21 26 17 33 17 41C17 50 24 56 32 56C40 56 47 50 47 41C47 33 43 26 32 26ZM32 26V56M20 26Q22 17 32 17Q42 17 44 26Q38 24 32 26Q26 24 20 26ZM27 17Q27 11 32 11Q37 11 37 17M28 12Q24 10 24 6M36 12Q40 10 40 6M18 33L9 28V20M17 42H7V48M20 50L12 54V59M46 33L55 28V20M47 42H57V48M44 50L52 54V59" />
      <path d="M27 32Q23 38 25 47M37 32Q41 38 39 47" />
    </>
  ),
  lente: (
    <>
      <circle cx="27" cy="26" r="17" />
      <circle cx="27" cy="26" r="13" />
      <path d="M39 38L42 41M40.5 43.5L44.5 39.5L57 52Q57 56 53 56ZM18.5 24A9 9 0 0 1 25 17.5" />
    </>
  ),
  candela: (
    <>
      <path d="M32 30V52M22 56H42M25 56Q26 52 32 52Q38 52 39 56M12 28Q12 42 32 42Q52 42 52 28M29 30V18H35V30M8.5 28V18H15.5V28M48.5 28V18H55.5V28M27 30H37M7 28H17M47 28H57" />
      <path
        className="pieno"
        d="M32 6Q36 12 32 15.5Q28 12 32 6ZM12 6Q16 12 12 15.5Q8 12 12 6ZM52 6Q56 12 52 15.5Q48 12 52 6Z"
      />
    </>
  ),
  orologio: (
    <>
      <circle cx="32" cy="37" r="19" />
      <circle cx="32" cy="37" r="15.5" />
      <path d="M29 18V13H35V18M27 9a5 4 0 0 1 10 0a5 4 0 0 1-10 0M32 37V26.5M32 37L39.5 41M32 24v1.5M32 48.5V50M19 37h1.5M43.5 37H45" />
      <circle cx="32" cy="37" r="1.8" className="pieno" />
    </>
  ),
  sottomarino: (
    <>
      <path d="M4 38Q14 26 30 26Q46 26 52 38Q46 50 30 50Q14 50 4 38ZM22 27V19H35V26.5M28 19V10H34M52 38H56M56 38Q50 31 57 26Q62 33 56 38ZM56 38Q50 45 57 50Q62 43 56 38ZM10 58q4-3 8 0t8 0 8 0 8 0 8 0" />
      <circle cx="30" cy="38" r="6" />
      <circle cx="16.5" cy="38" r="2" className="pieno" />
      <circle cx="43" cy="38" r="2" className="pieno" />
    </>
  ),
  penna: (
    <>
      <path d="M14 53Q26 32 45 16M19 44Q13 24 32 13Q43 7 55 7Q56 20 48 30L41 31L44 35Q36 44 23 45M32 13L33 21M23 21L27 28M26 57H52" />
      <path className="pieno" d="M16 46L20.5 49L10 59Z" />
    </>
  ),
  libro: (
    <>
      <path d="M32 17Q22 9 6 12V48Q22 45 32 53Q42 45 58 48V12Q42 9 32 17ZM32 17V53M12 20Q20 19 26 23M12 28Q20 27 26 31M12 36Q20 35 26 39M52 20Q44 19 38 23M52 28Q44 27 38 31" />
      <path className="pieno" d="M43 46V60L46.5 56.5 50 60V46Q46 45.5 43 46Z" />
    </>
  ),
  burattino: (
    <>
      <path d="M11 27H43M15 27L26 4L39 27M15 27V37Q15 49 27 49Q39 49 39 40L59 35Q61 32 58 31L39 31V27M39 40H29V44M15 32Q9 32 9 36.5Q9 41 15 41M20 32Q23 36 20 41M22 49V54M32 49V54M11 60Q14 54 19 57Q23 52 27 56Q31 52 35 57Q40 54 43 60Z" />
      <circle cx="32" cy="33.5" r="2.3" className="pieno" />
      <circle cx="26" cy="19" r="1.8" className="pieno" />
    </>
  ),
  gatto: (
    <>
      <path d="M13 9L15 30C15 45 23 54 32 54C41 54 49 45 49 30L51 9L39 18Q32 16 25 18ZM17 15L19 23M47 15L45 23M32 41V45M32 45Q28.5 49 25 46M32 45Q35.5 49 39 46M6 36L17 38M6 45L18 43M58 36L47 38M58 45L46 43" />
      <path
        className="pieno"
        d="M20 32Q24 26.5 28 32Q24 36 20 32ZM36 32Q40 26.5 44 32Q40 36 36 32ZM29 38.5H35L32 42Z"
      />
    </>
  ),
  cane: (
    <>
      <path d="M21 13Q32 8 43 13L46 30Q46 38 42 42Q42 54 32 54Q22 54 22 42Q18 38 18 30ZM21 13Q11 12 9 22Q7 34 13 39Q18 36 18.5 27M43 13Q53 12 55 22Q57 34 51 39Q46 36 45.5 27M32 42V46M32 46Q28 50 25.5 46.5M32 46Q36 50 38.5 46.5" />
      <path className="pieno" d="M27 36.5Q32 34 37 36.5Q36 42 32 42.5Q28 42 27 36.5Z" />
      <circle cx="25.5" cy="27" r="2.3" className="pieno" />
      <circle cx="38.5" cy="27" r="2.3" className="pieno" />
    </>
  ),
  volpe: (
    <>
      <path d="M10 9L13 31L32 55L51 31L54 9L40 20H24ZM13 31Q24 31 29 47M51 31Q40 31 35 47M15 16L18 25M49 16L46 25" />
      <path
        className="pieno"
        d="M28 47H36L32 53ZM21 29L27 31.5 22.5 33.5ZM43 29L37 31.5 41.5 33.5Z"
      />
    </>
  ),
  coniglio: (
    <>
      <path d="M25 30C15 24 14 6 20 5C27 5 29 18 29 28M39 30C49 24 50 6 44 5C37 5 35 18 35 28M29 28Q32 27 35 28C44 29 48 35 48 41C48 50 41 56 32 56C23 56 16 50 16 41C16 35 20 29 29 28M21 11Q23 17 24.5 23M43 11Q41 17 39.5 23M32 46V49M32 49Q29 52 26.5 50M32 49Q35 52 37.5 50M8 43L17 44M8 50L18 48M56 43L47 44M56 50L46 48" />
      <circle cx="24.5" cy="39" r="2.3" className="pieno" />
      <circle cx="39.5" cy="39" r="2.3" className="pieno" />
      <path className="pieno" d="M29 43H35L32 46.5Z" />
    </>
  ),
  gufo: (
    <>
      <path d="M14 9Q17 17 32 17Q47 17 50 9Q54 22 51 34Q50 54 32 56Q14 54 13 34Q10 22 14 9ZM23 41Q27 45 32 41Q37 45 41 41M20 47Q26 51 32 47Q38 51 44 47M26 56V59M38 56V59" />
      <circle cx="23.5" cy="28" r="7.5" />
      <circle cx="40.5" cy="28" r="7.5" />
      <circle cx="23.5" cy="28" r="3" className="pieno" />
      <circle cx="40.5" cy="28" r="3" className="pieno" />
      <path className="pieno" d="M29 31H35L32 38.5Z" />
    </>
  ),
  corvo: (
    <>
      <path d="M6 21L18 17Q21 10 29 10Q38 11 39 21Q50 27 54 40L60 53L47 49Q41 54 32 52Q18 49 18 34V24ZM18 17Q19 21 18 24M27 27Q29 40 47 42M31 26Q36 34 48 36M29 52V59M37 52V59M25 59H33M33 59H41" />
      <circle cx="27" cy="18" r="2" className="pieno" />
    </>
  ),
  cavallo: (
    <>
      <path d="M16 56Q17 44 27 35Q21 36 17 40L10 35Q12 24 24 15L25 7L32 13Q50 17 50 38Q50 48 46 56ZM35 14Q44 22 43 40M39 22L45 20M42 30L48.5 29M42 40L50 40M17 32L20 34" />
      <circle cx="26" cy="22" r="2" className="pieno" />
    </>
  ),
  tartaruga: (
    <>
      <path d="M11 42Q12 20 30 20Q47 20 49 42ZM30 20L23 29L26 42M30 20L38 29L35 42M23 29H38M23 29L14 32M38 29L47 32M49 38Q51 27 57 28Q62 30 60 36Q57 42 49 42M8 42H50M15 42L13 51H22L24 42M36 42L38 51H47L45 42M11 40L5 44" />
      <circle cx="56.5" cy="33" r="1.5" className="pieno" />
    </>
  ),
};
