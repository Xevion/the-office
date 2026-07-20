// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs';

// Your custom configs here
export default withNuxt(
  { ignores: ['app/components/ui/**'] },
  {
    rules: {
      // Prettier owns void-element formatting; leaving this on makes lint and format fight.
      'vue/html-self-closing': 'off',
    },
  },
);
