/** Entre la scène, chargée à part, et le terminal, qui fonctionne sans elle. */
export const bridge = {
  /** La scène peut-elle afficher le terminal dans l'écran de l'appareil ? */
  canHost: () => false,
  /** Le terminal à poser sur l'écran 3D. Il suit l'appareil jusqu'à la fin du retour, même fermé. */
  screen: null as HTMLElement | null,
  /** Ouvert dans l'écran 3D. */
  open: false,
  /** Le terminal a changé : la scène se redessine. */
  wake: () => {},
  /** « dd ». */
  onOpen: () => {},
  /** Une touche 3D a été cliquée : ce qu'elle écrit. */
  onType: (_key: string) => {},
  /** La scène ne peut plus porter le terminal (fenêtre réduite, contexte WebGL perdu). */
  onLost: () => {},
};
