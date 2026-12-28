import { github } from './session';
import type { WishItem, RecipeItem, BookItem } from './types';
import { createCollectionStorage } from './collectionStorage';

export const wishlistStorage = createCollectionStorage<WishItem>(github, 'wishlist');
export const recipeStorage = createCollectionStorage<RecipeItem>(github, 'recipes');
export const bookStorage = createCollectionStorage<BookItem>(github, 'books');
