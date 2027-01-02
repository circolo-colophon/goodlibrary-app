import type { ReactNode } from 'react';
import { oggi } from '../../dominio/date';
import { annoDaFissare } from '../../dominio/obiettivo';
import { ApriAggiungi } from '../ApriAggiungi';
import { Esterno } from '../inviti/ModuloChiave';
import { I_MIEI_TOKEN } from '../pagine/ModuloToken';
import { SCRITTE, type Scritta } from './pulsanti';
import './aiuto.css';

// Chi legge può non sapere nulla di informatica: frasi brevi, niente parole tecniche. Lo controlla
// `aiuto.test.tsx`, che pretende anche che ogni parola in grassetto sia una scritta vera dell'app.

/** Una scritta dell'app, con le stesse parole. */
function S({ di }: { di: Scritta }) {
  return <strong>{SCRITTE[di][0]}</strong>;
}

function Domanda({
  titolo,
  aperta,
  children,
}: {
  titolo: string;
  aperta?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={aperta}>
      <summary>{titolo}</summary>
      {children}
    </details>
  );
}

const Impostazioni = () => <a href="#/impostazioni">Impostazioni</a>;
const Amici = () => <a href="#/amici">Amici</a>;

export interface ChiLegge {
  /** Gestisce il circolo: ha anche le sue domande. */
  gestisce: boolean;
  /** Entra con un accesso tutto suo, che scade, e non con un invito. */
  accessoProprio: boolean;
  /** Come si chiama chi gestisce, se si sa. */
  gestore: string | null;
  /** Usa l'app su un iPhone senza averla messa sulla schermata Home. */
  senzaInstallare: boolean;
}

export function Domande({ gestisce, accessoProprio, gestore, senzaInstallare }: ChiLegge) {
  const chiGestisce = gestore ? `${gestore}, che gestisce il circolo` : 'chi gestisce il circolo';
  const safari = (
    <Domanda titolo="Posso usare l’app da Safari, sull’iPhone?" aperta={senzaInstallare}>
      <p>
        Meglio di no. Se non la apri per una settimana, Safari può cancellare ciò che l’app
        conserva. Perderesti i libri non ancora partiti, e dovresti rientrare con il tuo invito.
      </p>
      <p>Con l’app sulla schermata Home non succede. Per passare:</p>
      <ol>
        <li>
          Aspetta che in alto ci sia scritto <S di="aggiornato" />.
        </li>
        <li>
          In <Impostazioni /> tocca <S di="mioInvito" />, poi <S di="copiaLink" />.
        </li>
        <li>
          In Safari tocca <S di="condividi" />, il quadrato con la freccia in su. Se non lo vedi, è
          dentro il pulsante con i tre puntini. Poi scegli <S di="schermataHome" />. Se compare un
          interruttore per aprirla come app web, lascialo acceso.
        </li>
        <li>Apri GoodLibrary dalla schermata Home e incolla il link.</li>
      </ol>
      <p>
        Non hai un invito? Prima di passare tocca <S di="salvaCopia" />. Poi, nell’app nuova, tocca{' '}
        <S di="ripristina" />.
      </p>
      <p>
        Safari può farlo anche sul Mac. Lì è più sicuro usare Chrome. Vedi anche «Come installo
        l’app?».
      </p>
    </Domanda>
  );
  return (
    <div className="aiuto">
      {senzaInstallare && safari}

      <h2>I tuoi libri</h2>
      <Domanda titolo="Come aggiungo un libro in fretta?">
        <ol>
          <li>
            Tocca <ApriAggiungi>Aggiungi</ApriAggiungi>: sul telefono si apre la fotocamera.
            Fotografa solo la copertina.
          </li>
          <li>Aspetta che l’app legga titolo e autore. La prima volta ci mette di più.</li>
          <li>
            Tocca <S di="salvaDopo" />, controlla e salva.
          </li>
          <li>
            Alla domanda <S di="doveLoMetto" /> rispondi con un tocco.
          </li>
          <li>
            Se vuoi, rispondi a <S di="quantePagine" />: scrivi l’ultimo numero stampato in fondo al
            libro. Se ha più volumi, scrivi la somma. Si salva da solo.
          </li>
          <li>
            Se vuoi, scegli il <S di="genere" />: basta un tocco. Vedi la domanda qui sotto.
          </li>
          <li>
            <S di="unAltro" /> riapre la fotocamera.
          </li>
        </ol>
        <p>
          Se quel pulsante non c’è, l’app non ha letto tutto: tocca <S di="continua" /> e scrivi tu
          ciò che manca.
        </p>
        <p>
          Quando hai tempo, apri il libro e tocca <S di="completa" />. Se mancano le pagine, l’app
          te le chiede alla fine, insieme al genere.
        </p>
        <p>
          In <S di="desideri" /> vanno i libri che vorresti ma non hai ancora. Quando ne avrai uno,
          fotografalo: l’app ti propone di spostarlo.
        </p>
        <p>
          Un amico ha lo stesso libro? Aprilo nella sua libreria e tocca <S di="anchIo" />: ne hai
          subito una copia tua, senza fare foto.
        </p>
      </Domanda>
      <Domanda titolo="Come scelgo il genere di un libro?">
        <p>
          Quando hai salvato un libro, accanto a <S di="genere" /> tocchi quello giusto. La riga
          scorre di lato. Puoi sceglierne fino a tre, o nessuno. Per toglierne uno, toccalo di
          nuovo.
        </p>
        <p>
          Prima trovi i generi degli altri tuoi libri dello stesso autore, poi quelli che usi di
          più.
        </p>
        <p>
          Se non c’è, tocca <S di="nuovoGenere" /> in fondo alla riga e scrivilo. Lo ritrovi anche
          per gli altri tuoi libri. Quando nessun libro lo usa più, sparisce da solo.
        </p>
        <p>
          Per cambiarlo dopo, apri il libro e tocca <S di="modificaDati" />.
        </p>
      </Domanda>
      <Domanda titolo="Come fotografo bene il colophon?">
        <p>
          Il colophon è la pagina con le scritte piccole: l’editore, gli anni, il segno ©. Di solito
          è dietro la pagina con il titolo. A volte è in fondo al libro.
        </p>
        <ul>
          <li>Apri bene il libro e tieni piatta la pagina. Le righe curve si leggono male.</li>
          <li>Mettiti alla luce, senza l’ombra del telefono sulla pagina.</li>
          <li>
            Tieni il telefono dritto sopra la pagina, abbastanza vicino da riempire lo schermo.
          </li>
          <li>Aspetta che le scritte siano nitide, poi scatta.</li>
        </ul>
        <p>
          È venuta male? Tocca <S di="rifai" />. Se il telefono sa copiare il testo da una foto,
          puoi usare <S di="incollaTesto" />. Altrimenti scrivi i dati a mano, o lasciali vuoti.
        </p>
      </Domanda>
      <Domanda titolo="Come salvo una frase che mi piace?">
        <ol>
          <li>
            Accanto al libro che stai leggendo, o nella scheda di un tuo libro, tocca{' '}
            <S di="aggiungiCitazione" />.
          </li>
          <li>
            Fotografa la pagina dall’alto, con buona luce. Tienila ben aperta, e prima di scattare
            guarda che sia a fuoco anche vicino alla piega: lì le righe si incurvano, e le parole si
            leggono male.
          </li>
          <li>
            Tocca la prima riga della frase e poi l’ultima. Puoi farlo anche mentre l’app legge.
          </li>
          <li>
            Confronta il testo con le righe della foto, che stanno sopra. Correggi o accorcia, poi
            salva.
          </li>
        </ol>
        <p>
          Se preferisci scrivere, o incollare, tocca <S di="scriviAMano" />. Hai scelto le righe
          sbagliate? Tocca <S di="scegliAltreRighe" />.
        </p>
        <p>
          Se nella foto si vede anche la pagina accanto, l’app la mette in ombra e legge solo quella
          inquadrata. Vuoi l’altra? Toccala. Se i bordi non sono giusti tocca <S di="spostaBordi" />
          , trascina le due linee e poi tocca <S di="rileggiTraLinee" />.
        </p>
        <p>
          L’app segnala le parole che ha letto male, ma non le corregge da sola. Se non riesce a
          leggere la pagina te lo dice, e puoi rifare la foto.
        </p>
        <p>
          Se la foto è poco leggibile, gli errori possono essere anche dove non li segnala. Conviene
          toccare <S di="rifaiPagina" />. Con <S di="continuaLoStesso" /> correggi il testo tu,
          guardando il libro.
        </p>
        <p>
          La foto non lascia il tuo dispositivo, e si elimina quando salvi. Se ti interrompi, dopo
          trovi <S di="riprendiCitazione" />.
        </p>
        <p>
          Le citazioni stanno nella scheda del libro. Tutte insieme sono nel{' '}
          <a href="#/diario">Diario</a>, sotto <S di="schedaCitazioni" />. Le leggono anche i tuoi
          amici, aprendo il tuo libro.
        </p>
      </Domanda>
      <Domanda titolo="Come faccio un’immagine con i libri che ho letto quest’anno?">
        <ol>
          <li>
            Apri le <a href="#/statistiche">Statistiche</a>. Sul telefono ci arrivi dal Diario.
          </li>
          <li>Scegli l’anno, poi tocca il pulsante con il suo nome: «Il tuo 2026 in libri».</li>
          <li>Tocca la copertina del tuo libro preferito: diventa la più grande.</li>
          <li>
            Se un libro non ce lo vuoi, tocca <S di="nascondi" />. Resta nella tua libreria.
          </li>
          <li>
            Tocca <S di="condividi" /> o <S di="scarica" />.
          </li>
        </ol>
        <p>
          Sull’iPhone, per tenerla tra le foto, tocca <S di="condividi" /> e poi «Salva immagine».
        </p>
        <p>
          Manca un libro? L’app deve sapere quando l’hai finito. Quelli senza data sono elencati in
          alto nella stessa pagina: basta scrivere l’anno.
        </p>
        <p>
          La prima volta apri la pagina quando hai la rete: l’app scarica le copertine che sul tuo
          dispositivo non ci sono ancora.
        </p>
        <p>
          Dal 15 dicembre al 15 gennaio te lo propone l’app, nella Libreria. Se non ti interessa,
          tocca <S di="nonQuestAnno" />.
        </p>
        <p>
          Nell’immagine non ci sono né il tuo nome né le recensioni. La vede solo chi la riceve da
          te.
        </p>
      </Domanda>
      <Domanda titolo="Posso fissare quanti libri leggere in un anno?">
        <ol>
          <li>
            Apri le <a href="#/statistiche">Statistiche</a>. Sul telefono ci arrivi dal Diario.
          </li>
          <li>
            Sotto i numeri tocca <S di="fissaObiettivo" /> {annoDaFissare(oggi())}.
          </li>
          <li>Scegli quanti libri con i tasti meno e più, o scrivi il numero. Poi salva.</li>
        </ol>
        <p>
          Contano i libri che hai finito, anche quelli riletti. Per ripensarci tocca{' '}
          <S di="cambiaObiettivo" />, poi scrivi un altro numero o scegli <S di="togliObiettivo" />.
        </p>
        <p>
          Dal 15 al 31 dicembre il pulsante propone l’anno dopo. Quando l’hai fissato, per rivederlo
          o cambiarlo tocca <S di="apriAnno" /> e l’anno. Più tardi lo trovi nell’elenco in cima
          alle Statistiche.
        </p>
        <p>
          È facoltativo, e l’app non te lo ricorda mai. Gli obiettivi degli anni passati restano, ma
          non si cambiano più.
        </p>
        <p>
          Nell’app lo vedi solo tu: né gli amici né chi gestisce il circolo. Come per i libri, una
          persona esperta del circolo potrebbe riuscire a leggerlo.
        </p>
      </Domanda>
      <Domanda titolo="Come porto qui i libri che ho su Goodreads?">
        <p>Serve un file che si scarica da un computer. Dall’app di Goodreads non si può.</p>
        <ol>
          <li>Da un computer apri il sito di Goodreads ed entra.</li>
          <li>In alto apri «My Books».</li>
          <li>A sinistra, sotto «Tools», scegli «Import and export».</li>
          <li>Premi «Export Library» e aspetta: può volerci qualche minuto.</li>
          <li>Scarica il file dal link «Your export from…», che compare nella stessa pagina.</li>
          <li>
            Se vuoi importarlo dal telefono, mandati il file. Altrimenti apri GoodLibrary sul
            computer.
          </li>
          <li>
            In <Impostazioni /> tocca <S di="importa" /> e scegli il file.
          </li>
        </ol>
        <p>
          Prima di salvare vedi l’elenco, e togli ciò che non vuoi. I libri che hai già non si
          aggiungono. Se uno somiglia a un altro lo trovi sotto <S di="daGuardare" />, e decidi tu.
        </p>
        <p>
          Con <S di="completaDate" />, se vuoi, l’app prende da Goodreads il giorno in cui hai
          finito un libro. Lo fa solo dove qui hai scritto l’anno o il mese.
        </p>
        <p>
          Alcune cose non arrivano. Nel file non ci sono le copertine, e di un libro riletto c’è
          solo l’ultima lettura. Le note che su Goodreads vedi solo tu restano fuori: qui le
          leggerebbero gli amici.
        </p>
        <p>
          Se ci ripensi tocca <S di="annullaImporta" />: si può finché non chiudi l’app. Usare due
          volte lo stesso file non crea doppioni.
        </p>
      </Domanda>
      <Domanda titolo="Come salvo una copia dei miei libri?">
        <p>
          In <Impostazioni /> tocca <S di="salvaCopia" />. Trovi il file tra quelli scaricati.
          Dentro ci sono solo i tuoi libri, con copertine, letture, recensioni e citazioni.
        </p>
        <p>Tienilo anche in un altro posto, per esempio su un computer.</p>
        <p>
          Per rimettere i libri al loro posto tocca <S di="ripristina" /> e scegli quel file. L’app
          aggiunge ciò che manca. Se qualcosa è diverso, scegli tu.
        </p>
      </Domanda>
      <Domanda titolo="Che cosa succede se cancello la mia libreria?">
        <p>
          Con <S di="cancella" /> spariscono i tuoi libri, le letture, le recensioni e le citazioni,
          da tutti i tuoi dispositivi. Gli amici non li vedono più.
        </p>
        <p>
          Restano le amicizie, e le copie che gli amici si sono fatti con <S di="anchIo" />.
        </p>
        <p>
          Puoi annullare finché non chiudi l’app. Dopo ti serve una copia: salvala prima di
          cancellare.
        </p>
        <p>
          Nell’archivio del circolo resta una traccia di ciò che cancelli. L’app non la mostra, ma
          una persona esperta potrebbe ritrovarla.
        </p>
      </Domanda>

      <h2>Gli amici</h2>
      <Domanda titolo="Chi vede i miei libri?">
        <ul>
          <li>I tuoi amici. Vedono libri, voti, date, recensioni e citazioni, e tu vedi i loro.</li>
          <li>
            {gestisce
              ? 'Gestisci tu il circolo: tutti vedono la tua libreria, e tu vedi quella di tutti.'
              : `${chiGestisce.charAt(0).toUpperCase()}${chiGestisce.slice(1)}. Vede la libreria di tutti.`}
          </li>
          {!gestisce && (
            <li>
              Nessun altro. Le altre persone vedono solo il tuo nome e il tuo emblema, e possono
              chiederti l’amicizia. Decidi tu.
            </li>
          )}
        </ul>
        <p>Nell’app i tuoi libri li modifichi solo tu.</p>
        <p>
          Attenzione: l’app nasconde i libri, non li chiude in una cassaforte. Una persona esperta
          che fa parte del circolo potrebbe riuscire a leggerli, o anche a cambiarli o cancellarli:
          ogni tanto salva una copia. Non scrivere nulla che non diresti a tutti.
        </p>
      </Domanda>
      <Domanda titolo="Che cos’è il disegno accanto ai nomi?">
        <p>
          È l’emblema: un simbolo preso da un libro, con un colore e uno sfondo. All’inizio ci sono
          le iniziali. Per scegliere il tuo:
        </p>
        <ol>
          <li>
            In <Amici /> tocca la prima scheda, <S di="laTuaPagina" />. Poi <S di="cambiaEmblema" />
            .
          </li>
          <li>
            Scegli il disegno, poi il colore, poi lo sfondo. Oppure tocca <S di="aCaso" />.
          </li>
          <li>Chiudi. Ogni tocco si salva da solo.</li>
        </ol>
        <p>
          Se hai letto l’opera da cui viene un disegno, lo trovi per primo, con scritto{' '}
          <S di="haiLetto" />.
        </p>
        <p>
          Ci hai ripensato? Scegli <S di="leIniziali" />.
        </p>
        <p>
          Il tuo emblema lo vedono tutti gli iscritti, come il tuo nome. Per sapere da dove viene
          quello di un amico, apri la sua pagina e toccalo.
        </p>
      </Domanda>
      <Domanda titolo="Che cosa vede un amico quando apre il mio nome?">
        <p>
          La tua pagina, con i tuoi libri. Per vederla anche tu apri <Amici />: in cima c’è la tua
          scheda, <S di="laTuaPagina" />.
        </p>
        <p>
          Da lì tocca <S di="cambiaNome" /> se vuoi che gli altri ti leggano in un altro modo.
        </p>
        <p>
          In cima puoi mettere fino a cinque libri che ti rappresentano. Tocca{' '}
          <S di="scegliCinque" />, poi spostali con le frecce. Se non ne scegli, gli amici non
          vedono nulla di vuoto.
        </p>
      </Domanda>
      <Domanda titolo="Che cos’è un ex libris?">
        <p>
          È l’etichetta che si incolla dentro un libro per dire di chi è. L’app fa la tua, con il
          tuo emblema e il tuo nome:
        </p>
        <ol>
          <li>
            Apri la tua pagina e tocca <S di="exlibris" />.
          </li>
          <li>Scegli uno dei tre disegni.</li>
          <li>
            Tocca <S di="scarica" /> e stampa l’immagine.
          </li>
        </ol>
        <p>
          Gli amici lo vedono solo se attivi <S di="mostraExlibris" />.
        </p>
      </Domanda>
      <Domanda titolo="Ho aperto il mio link d’invito: devo cancellarlo?">
        <p>Sì, ma solo quando sei già nell’app. Chi ha quel link può entrare al posto tuo.</p>
        <ol>
          <li>Cancella dalla chat il messaggio con il link.</li>
          <li>Cancella il link dalla cronologia, cioè dall’elenco delle pagine che hai aperto.</li>
        </ol>
        <p>Non ti serve più: per un altro telefono ne fai uno nuovo dall’app.</p>
      </Domanda>

      <h2>Telefono e computer</h2>
      <Domanda titolo="Posso cambiare i colori dell’app?">
        <p>
          Sì. In <Impostazioni />, sotto <S di="aspetto" />, scegli come vedere i libri: in Vetrina
          di fronte, in Scaffale di costa. Più in basso, sotto <S di="colore" />, scegli una delle
          tre tinte.
        </p>
        <p>In Scaffale tocca un libro: si alza, e di lato o in alto ne vedi la copertina.</p>
        <p>
          Ogni aspetto ricorda la sua tinta. La scelta vale solo su quel dispositivo, e gli amici
          non la vedono.
        </p>
        <p>
          In certi periodi dell’anno dietro Libreria, Amici e Diario passano neve, petali, lucciole
          o foglie: se non li vuoi, togli <S di="effetti" />.
        </p>
        <p>
          Se i movimenti ti danno fastidio, attiva «Riduci movimento» nelle impostazioni del
          telefono o del computer. L’app lo rispetta.
        </p>
      </Domanda>
      <Domanda titolo="Come installo l’app?">
        <p>
          In <Impostazioni /> guarda sotto <S di="installa" />. Trovi un pulsante, oppure i passi
          per il tuo dispositivo. Se non c’è, l’app è già installata.
        </p>
        <p>
          Con Chrome ed Edge, su Android e sul computer, i tuoi libri sono già nell’app. Vale anche
          per Firefox su Android e su Windows.
        </p>
        <p>
          Con Safari, su iPhone, iPad e Mac, l’app installata parte vuota. Per ritrovare i tuoi
          libri ti serve di nuovo il tuo invito: lo copi da lì, al primo passo.
        </p>
        <p>
          Prima controlla che in alto ci sia scritto <S di="aggiornato" />. Ciò che non è ancora
          partito resterebbe in Safari.
        </p>
        <p>Firefox su Mac e Linux non può installarla: lì usa Chrome.</p>
      </Domanda>
      <Domanda titolo="Come uso l’app anche su un altro dispositivo?">
        <ol>
          <li>
            Dove l’app funziona già, apri <Impostazioni /> e tocca <S di="mioInvito" />.
          </li>
          <li>Compare un quadrato a puntini. Inquadralo con la fotocamera dell’altro telefono.</li>
          <li>Segui i passi sullo schermo. I tuoi libri arrivano da soli.</li>
        </ol>
        <p>
          Per un computer tocca <S di="copiaLink" />, mandalo a te e aprilo lì. Poi cancella il
          messaggio.
        </p>
      </Domanda>
      <Domanda titolo="Ho cambiato o perso il telefono: che cosa faccio?">
        <p>
          I tuoi libri sono anche nell’archivio del circolo. Perdi solo ciò che non era ancora
          partito dal telefono vecchio.
        </p>
        <ul>
          {gestisce ? (
            <li>
              Il telefono è perso o rubato? Segui subito i passi di «Ho perso il mio telefono, o me
              l’hanno rubato», più in basso.
            </li>
          ) : (
            <li>
              Il telefono è perso o rubato? Dillo subito a {chiGestisce}, anche se usi l’app
              altrove. Chi lo trova potrebbe entrare al posto tuo.
            </li>
          )}
          <li>
            Hai l’app anche altrove? Usa <S di="mioInvito" />, come spiegato qui sopra.
          </li>
          {gestisce ? (
            <li>
              Non ce l’hai altrove? Collegati di nuovo da <Impostazioni />, come la prima volta.
            </li>
          ) : (
            <li>Non ce l’hai altrove? Chiedi un link nuovo a {chiGestisce}.</li>
          )}
          <li>
            Vuoi darlo a qualcuno? Aspetta che in alto ci sia scritto <S di="aggiornato" />, poi
            cancella tutto dalle impostazioni del telefono.
          </li>
        </ul>
      </Domanda>
      {!senzaInstallare && safari}

      <h2>Le scritte in alto</h2>
      <Domanda titolo="Che cosa vuol dire quello che leggo in alto?">
        <dl>
          <Voce di="aggiornato">È tutto a posto.</Voce>
          <Voce di="aggiorno">L’app manda e riceve le novità. Puoi continuare a usarla.</Voce>
          <Voce di="daInviare" prima="3 ">
            Ciò che hai scritto è su questo dispositivo. Partirà da solo.
          </Voce>
          <Voce di="senzaRete">
            Puoi usare l’app lo stesso. Le novità partono quando torna la rete.
          </Voce>
          <Voce di="scelte" prima="2 ">
            Hai cambiato la stessa cosa su due dispositivi. Tocca la scritta e scegli quale tenere.
          </Voce>
          <Voce di="controlla">
            Alcuni tuoi libri stanno per sparire da qui. Tocca la scritta. Se non li hai cancellati
            tu, scegli <S di="nonSonoStatoIo" />.
          </Voce>
          <Voce di="fermo">
            Hai detto che non sei stato tu a cancellare quei libri. Qui restano, ma non parte e non
            arriva più nulla.{' '}
            {gestisce
              ? 'Quando è tutto a posto, tocca la scritta e poi'
              : `Avvisa ${chiGestisce}. Quando ti dà il via, tocca la scritta e poi`}{' '}
            <S di="rimetti" />.
          </Voce>
          <Voce di="riprendo">
            I libri del circolo sono tanti e serve una pausa. Quelli già arrivati restano, gli altri
            arrivano da soli a quell’ora. Se chiudi l’app, riaprila dopo.
          </Voce>
          <Voce di="nonRiesco">
            I tuoi libri restano qui. Riprova più tardi. Se non passa, tocca la scritta e leggi il
            motivo{gestisce ? '.' : ': potrebbe servirti un link nuovo.'}
          </Voce>
          <Voce di="nonCollegato">
            I tuoi libri stanno solo su questo dispositivo. Per vederli anche altrove tocca la
            scritta e usa il tuo invito.
          </Voce>
          <Voce di="errore">
            L’app non riesce più a entrare nel circolo. Tocca la scritta e leggi il motivo.
          </Voce>
          {accessoProprio && (
            <Voce di="tokenDaCambiare">
              Il tuo accesso sta per scadere. Tocca la scritta, poi <S di="cambiaToken" />, e segui
              i passi.
            </Voce>
          )}
          {gestisce && (
            <Voce di="chiaveDaRinnovare">
              La chiave del circolo sta per scadere. Tocca la scritta, poi <S di="rinnova" />.
            </Voce>
          )}
        </dl>
      </Domanda>

      {gestisce && <PerChiGestisce />}
    </div>
  );
}

function Voce({ di, prima, children }: { di: Scritta; prima?: string; children: ReactNode }) {
  return (
    <div>
      <dt>
        {prima}
        <S di={di} />
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

function PerChiGestisce() {
  const persone = <a href="#/inviti">Inviti</a>;
  return (
    <>
      <h2>Per chi gestisce il circolo</h2>
      <p className="nota">Queste risposte le vedi solo tu.</p>
      <Domanda titolo="Come invito una persona?">
        <ol>
          <li>
            In <a href="#/amici">Amici</a> tocca <S di="invita" />.
          </li>
          <li>
            Scrivi come si chiama e tocca <S di="preparaInvito" />.
          </li>
          <li>Mandale il link in una chat a due, non in un gruppo.</li>
        </ol>
        <p>Chi ha un link può entrare. Mandalo solo a persone di cui ti fidi.</p>
      </Domanda>
      <Domanda titolo="Un amico ha cambiato telefono, o non riesce più a entrare">
        <p>
          In {persone}, accanto al suo nome, tocca <S di="mandaLink" />. I suoi libri tornano da
          soli.
        </p>
      </Domanda>
      <Domanda titolo="Ho perso il mio telefono, o me l’hanno rubato">
        <p>Fallo subito, da un computer o da un altro telefono.</p>
        <ol>
          <li>
            Entra sul sito di GitHub con il tuo account. Apri{' '}
            <Esterno href={I_MIEI_TOKEN}>la pagina dei token</Esterno> ed elimina quello del
            telefono perso.
          </li>
          <li>
            Usi lo stesso token anche altrove? Lì apri <Impostazioni /> e tocca{' '}
            <S di="cambiaToken" />.
          </li>
        </ol>
        <p>
          Da quel telefono mandavi gli inviti, o eri nell’app con un link? Allora c’era anche la
          chiave del circolo. Se non lo sai, fai come se ci fosse:
        </p>
        <ol>
          <li>
            Per prima cosa elimina la chiave vecchia. Si fa nella stessa pagina di GitHub, ma
            entrando con l’account di servizio.
          </li>
          <li>
            Poi, da un altro tuo dispositivo, apri {persone} e tocca <S di="rinnova" />. Se non c’è,
            vai a <S di="preparaChiave" />. Segui i passi per crearne una nuova.
          </li>
          <li>
            Se l’app dice che non è la chiave in uso, tocca <S di="nuovaUsala" />.
          </li>
          <li>
            Sempre in {persone}, tocca <S di="mandaLink" /> accanto a ogni nome. Serve a tutti,
            anche se l’app dice che passano da soli.
          </li>
        </ol>
        <p>Finché non aprono il link nuovo, i loro libri restano dove sono ma non si aggiornano.</p>
      </Domanda>
      <Domanda titolo="Un amico ha perso il telefono, o un link è finito in mani sbagliate">
        <p>
          La chiave del circolo è una sola, uguale per tutti. Per lasciare fuori qualcuno bisogna
          cambiarla.
        </p>
        <ol>
          <li>
            In {persone}, accanto al nome di chi ha perso il telefono o il link, tocca{' '}
            <S di="rimuovi" /> e segui i passi. Elimina subito la chiave vecchia.
          </li>
          <li>
            Tocca <S di="riammetti" /> accanto allo stesso nome. I suoi libri non si perdono.
          </li>
          <li>Manda un link nuovo a tutti.</li>
        </ol>
        <p>
          <S di="rinnova" /> qui non basta: anche chi ha il link vecchio riceverebbe la chiave
          nuova.
        </p>
      </Domanda>
      <Domanda titolo="Sono spariti i libri di più persone">
        <ol>
          <li>
            Elimina la chiave del circolo: così non entra più nessuno. Si fa sul sito di GitHub,
            entrando con l’account di servizio.
          </li>
          <li>
            Di’ a tutti di scegliere <S di="nonSonoStatoIo" />.
          </li>
          <li>Segui le istruzioni per il ripristino che hai sul tuo computer.</li>
        </ol>
      </Domanda>
      <Domanda titolo="La chiave del circolo scade?">
        <p>
          Sì, di solito dopo un anno. L’app te lo dice 30 giorni prima. In {persone} tocca{' '}
          <S di="rinnova" />.
        </p>
        <p>
          Gli altri devono solo aprire l’app prima che la chiave vecchia scada. A chi non lo fa
          servirà un link nuovo.
        </p>
      </Domanda>
    </>
  );
}
