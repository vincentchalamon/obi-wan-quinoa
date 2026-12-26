/** Lu par TalkBack à chaque changement de page. */
export function PageTitle({ children }: { children: string }) {
  return <title>{`${children} - Obi-Wan Quinoa`}</title>
}
