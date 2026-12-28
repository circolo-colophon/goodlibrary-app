export type EsitoPersistenza = 'concessa' | 'negata' | 'non-supportata';

/**
 * Chiede al browser di non cancellare i dati dell'app quando lo spazio scarseggia.
 * Si può chiamare più volte: una volta concessa, la persistenza resta concessa.
 */
export async function chiediPersistenza(
  storage: Pick<StorageManager, 'persist'> | undefined = navigator.storage,
): Promise<EsitoPersistenza> {
  if (typeof storage?.persist !== 'function') return 'non-supportata';
  try {
    return (await storage.persist()) ? 'concessa' : 'negata';
  } catch {
    return 'negata';
  }
}
