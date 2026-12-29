(() => {
  const revealSelector = [
    'section',
    '.project-card',
    '.ergo-home-card',
    '.ergo-v2-card',
    '.card',
    '.item',
    '.metric',
    '.surface-card',
    '.status-card',
    '.arch-node',
    '.arch-note',
    '.roadmap-item',
    '.tech-card',
    '.service-card',
    '.redwatch-isolated-card'
  ].join(',')

  const prepareReveal = () => {
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const nodes = Array
      .from(document.querySelectorAll(revealSelector))
      .filter((node) => {
        if (node.closest('[data-no-reveal]')) return false
        if (node.classList.contains('mm-reveal')) return false
        return true
      })

    nodes.forEach((node, index) => {
      node.classList.add('mm-reveal')
      node.classList.add(`mm-reveal-delay-${index % 4}`)
    })

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('mm-visible')
        observer.unobserve(entry.target)
      })
    }, {
      root: null,
      threshold: 0.12,
      rootMargin: '0px 0px -8% 0px'
    })

    nodes.forEach((node) => observer.observe(node))
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', prepareReveal)
  } else {
    prepareReveal()
  }
})()
