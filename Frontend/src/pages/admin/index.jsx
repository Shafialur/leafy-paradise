import { Navigate, Route, Routes } from 'react-router';
import AdminLayout from './AdminLayout';
import Overview from './Overview';
import Products from './Products';
import Categories from './Categories';
import Orders from './Orders';
import Offers from './Offers';
import Visitors from './Visitors';

/**
 * The owner dashboard. Loaded as its own bundle the first time an admin opens
 * /admin, so shoppers never download it.
 */
export default function AdminApp() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<Overview />} />
        <Route path="products" element={<Products />} />
        <Route path="categories" element={<Categories />} />
        <Route path="orders" element={<Orders />} />
        <Route path="offers" element={<Offers />} />
        <Route path="visitors" element={<Visitors />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}
