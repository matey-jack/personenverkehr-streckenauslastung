// Shows the data-tooltip of the element under the mouse beside the mouse, without the delay of a title attribute.
{
  const offset = 12;
  const tooltip = document.createElement('div');
  tooltip.id = 'tooltip';
  tooltip.role = 'tooltip';
  tooltip.hidden = true;
  document.body.append(tooltip);

  document.addEventListener('mousemove', event => {
    const text = event.target.closest?.('[data-tooltip]')?.dataset.tooltip;
    tooltip.hidden = !text;
    if (!text) return;
    if (tooltip.textContent !== text) tooltip.textContent = text;
    // Measured at the corner, where the edge of the window doesn't make it narrower. If there is no space right of
    // or below the mouse, it moves back into the window.
    tooltip.style.left = tooltip.style.top = '0';
    const { width, height } = tooltip.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const fitsRight = event.clientX + offset + width <= clientWidth;
    const left = fitsRight ? event.clientX + offset : event.clientX - offset - width;
    tooltip.style.left = Math.max(0, left) + 'px';
    tooltip.style.top = Math.max(0, Math.min(event.clientY + offset, clientHeight - height)) + 'px';
  });
  const hide = () => { tooltip.hidden = true; };
  document.documentElement.addEventListener('mouseleave', hide);
  // Something else is under the mouse then.
  document.addEventListener('scroll', hide, { passive: true });
}
