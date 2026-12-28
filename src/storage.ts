import { db } from './firebase';
import type { WishItem, RecipeItem } from './types';
import { createCollectionStorage } from './collectionStorage';

const wishlist = createCollectionStorage<WishItem>(db, 'wishlist');
const recipes = createCollectionStorage<RecipeItem>(db, 'recipes');

export const subscribeItems = wishlist.subscribe;
export const saveItems = wishlist.save;
export const subscribeRecipes = recipes.subscribe;
export const saveRecipes = recipes.save;
