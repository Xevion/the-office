// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs';

export default withNuxt({
  rules: {
    // Prettier owns void-element formatting; leaving this on makes lint and format fight.
    'vue/html-self-closing': 'off',
  },
});
