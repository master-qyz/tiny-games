export function openPause(ctx, { onresume }) { return ctx.ui.modal({ title: '暂停', body: '', buttons: [{ text: '继续' }], onclose: onresume }); }
