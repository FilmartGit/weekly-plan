function canAnimate(element: HTMLElement | null): element is HTMLElement {
  return Boolean(element?.isConnected)
    && document.documentElement.dataset.animations === 'on'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function animateEntrance(element: HTMLElement | null): Animation | undefined {
  if (!canAnimate(element)) return
  return element.animate(
    [{ opacity: 0.55, translate: '0 4px' }, { opacity: 1, translate: '0 0' }],
    { duration: 165, easing: 'ease-out' },
  )
}

export async function animateRemoval(element: HTMLElement | null): Promise<void> {
  if (!canAnimate(element)) return
  const animation = element.animate(
    [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -5px' }],
    { duration: 145, easing: 'ease-in', fill: 'forwards' },
  )
  await animation.finished.catch(() => undefined)
}

// Animate actual insertions and openings, not preference changes on existing elements.
export function observeMotion(root: HTMLElement): void {
  const inserted = '.goal-card, .task-list-item, .goal-tab-content[data-state="active"]:not([hidden]), dialog[open]'
  const animations = new Map<HTMLElement, Animation>()
  const observer = new MutationObserver((changes) => {
    const entering = new Set<HTMLElement>()
    for (const change of changes) {
      if (change.type === 'childList') {
        for (const node of change.addedNodes) {
          if (!(node instanceof HTMLElement)) continue
          if (node.matches(inserted)) entering.add(node)
          node.querySelectorAll<HTMLElement>(inserted).forEach((child) => entering.add(child))
        }
      } else if (change.target instanceof HTMLElement) {
        const target = change.target
        if (target.matches('dialog[open], .goal-tab-content[data-state="active"]:not([hidden])')) {
          entering.add(target)
        } else if (target.matches('details[open]')) {
          const content = target.querySelector<HTMLElement>(':scope > :not(summary)')
          if (content) entering.add(content)
        }
      }
    }
    for (const target of entering) {
      if (animations.has(target)) continue
      const animation = animateEntrance(target)
      if (!animation) continue
      animations.set(target, animation)
      void animation.finished.then(() => animations.delete(target), () => animations.delete(target))
    }
  })
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'data-state'] })
}
