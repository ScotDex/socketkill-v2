
<svelte:options css="injected" />
<script>
  import { onMount } from 'svelte'
  const slides = [
    {
      img: 'https://edge.socketkill.com/friendimage.webp',
      href: 'https://www.eveonline.com/signup?invc=e32ca441-aa95-4eb7-ad06-d2c6334a5872',
      alt: 'Start playing EVE Online with a bonus 1 million skill points',
      kind: 'referral',
    },
    {
      img: 'https://edge.socketkill.com/PartnerBadge2.webp',
      href: 'https://www.eveonline.com/partners',
      alt: 'Socket.Kill is an Eve Partner Site',
      kind: 'referral',
    },
    {
      img: 'https://edge.socketkill.com/support_me_on_kofi_badge_red.webp',
      href: 'https://ko-fi.com/socketkill',
      alt: 'Support Socketkill',
      kind: 'referral',
    },
    {
      img: 'https://edge.socketkill.com/preview-on-site-bg.webp',
      href: 'https://m.do.co/c/1808909b79cf',
      alt: 'Powered by Digital Ocean',
      kind: 'referral',
    },

    {
      img: 'https://edge.socketkill.com/protonmail.png',
      href: 'https://pr.tn/ref/G7P92RVM',
      alt: 'Try Protonmail.com',
      kind: 'referral',
    },

    {
      img: 'https://edge.socketkill.com/discount.webp',
      href: 'https://markeedragon.com/socketkill',
      alt: 'Use code socketkill',
      kind: 'referral',
    },
    


    
  ]

  let { interval = 8000, framed = false } = $props()
  let current = $state(0)
  let paused  = $state(false)
  onMount(() => { current = Math.floor(Math.random() * slides.length) })
  $effect(() => {
    if (paused || slides.length < 2) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => { current = (current + 1) % slides.length }, interval)
    return () => clearInterval(id)
  })
</script>

{#if slides.length}
  <section
    class="ref"
    class:framed
    aria-label="Referrals and sponsors"
    onmouseenter={() => (paused = true)}
    onmouseleave={() => (paused = false)}
    onfocusin={() => (paused = true)}
    onfocusout={() => (paused = false)}
  >
    <div class="stage">
      {#each slides as s, i}
        <a
          href={s.href}
          target="_blank"
          rel="sponsored noopener"
          class="item"
          class:on={i === current}
          aria-hidden={i !== current}
          tabindex={i === current ? 0 : -1}
        >
          <img src={s.img} alt={s.alt} width="600" height="300"
            loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
        </a>
      {/each}
    </div>

    <div class="meta">
      {#if slides.length > 1}
        <div class="dots" role="group" aria-label="Choose slide">
          {#each slides as _, i}
            <button type="button" aria-label={`Show slide ${i + 1}`}
              aria-current={i === current} onclick={() => (current = i)}></button>
          {/each}
        </div>
      {/if}
    </div>
  </section>
{/if}

<style>
  .ref {
    border-top: 1px solid var(--color-border-dim);
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .ref.framed {
    border: 1px solid var(--color-border-dim);
    background: rgb(13 15 19 / 0.85);
  }
  .stage {
    display: grid;
    position: relative;
    aspect-ratio: 2 / 1;
    background: var(--color-dark-bg);
    border: 1px solid var(--color-eve-border);
  }

  .item {
    grid-area: 1 / 1;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.8s ease-in-out;
  }

  .item.on { opacity: 1; pointer-events: auto; }

  .item:focus-visible { outline: 1px solid var(--color-neon-green); outline-offset: -3px; }

  .item img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .dots { display: flex; }

  .dots button {
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    display: grid;
    place-items: center;
  }

  .dots button::before {
    content: "";
    width: 18px;
    height: 3px;
    background: var(--color-border-mid);
  }

  .dots button[aria-current='true']::before { background: var(--color-neon-green); }

  .dots button:focus-visible { outline: 1px solid var(--color-neon-green); outline-offset: -2px; }

  @media (prefers-reduced-motion: reduce) {
    .item { transition: none; }
  }
</style>