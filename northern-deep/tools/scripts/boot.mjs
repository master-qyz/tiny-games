export default async ({ shot, step, ev, log, state, key }) => {
  await step(1); await shot('title'); log(await state());
};
