/** Fa salvare un file a chi usa l'app. */
export function scarica(file: Blob, nome: string): void {
  const collegamento = document.createElement('a');
  collegamento.href = URL.createObjectURL(file);
  collegamento.download = nome;
  collegamento.click();
  // Safari legge il file dopo il clic: revocare subito l'indirizzo lo farebbe fallire.
  setTimeout(() => URL.revokeObjectURL(collegamento.href), 60_000);
}
