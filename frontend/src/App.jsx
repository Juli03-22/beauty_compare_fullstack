import React, { useState, useEffect } from 'react';
import { ShoppingCart, Search, Sparkles, TrendingDown, Star, ChevronRight, Menu, X, User, LogOut, Heart } from 'lucide-react';
import axios from 'axios';
import './App.css';

// Configurar axios con el token
const api = axios.create({
  baseURL: '/api'
});

// Interceptor para agregar token a todas las peticiones
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function App() {
  const [products, setProducts] = useState([]);
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [selectedSkinType, setSelectedSkinType] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState({ items: [], count: 0, total: 0 });
  const [showCart, setShowCart] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [showCheckout, setShowCheckout] = useState(false);

  useEffect(() => {
    checkAuth();
    loadProducts();
    loadCategories();
    loadBrands();
  }, []);

  useEffect(() => {
    if (user) {
      loadCart();
    }
  }, [user]);

  useEffect(() => {
    filterProducts();
  }, [products, selectedCategory, selectedSubcategory, selectedBrand, selectedSkinType, searchQuery]);

  useEffect(() => {
    if (selectedCategory && selectedCategory !== 'all') {
      loadSubcategories(selectedCategory);
    }
  }, [selectedCategory]);

  const checkAuth = () => {
    const token = localStorage.getItem('token');
    const userData = localStorage.getItem('user');
    if (token && userData) {
      setUser(JSON.parse(userData));
    }
  };

  const loadProducts = async () => {
    try {
      const response = await api.get('/products');
      setProducts(response.data);
      setLoading(false);
    } catch (error) {
      console.error('Error loading products:', error);
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const response = await api.get('/categories');
      setCategories(['all', ...response.data]);
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  };

  const loadSubcategories = async (category) => {
    try {
      const response = await api.get(`/subcategories?category=${category}`);
      setSubcategories(response.data);
    } catch (error) {
      console.error('Error loading subcategories:', error);
    }
  };

  const loadBrands = async () => {
    try {
      const response = await api.get('/brands');
      setBrands(response.data);
    } catch (error) {
      console.error('Error loading brands:', error);
    }
  };

  const loadCart = async () => {
    try {
      const response = await api.get('/cart');
      setCart(response.data);
    } catch (error) {
      console.error('Error loading cart:', error);
    }
  };

  const filterProducts = () => {
    let filtered = products;
    
    if (selectedCategory !== 'all') {
      filtered = filtered.filter(p => p.category === selectedCategory);
    }
    if (selectedSubcategory) {
      filtered = filtered.filter(p => p.subcategory === selectedSubcategory);
    }
    if (selectedBrand) {
      filtered = filtered.filter(p => p.brand === selectedBrand);
    }
    if (selectedSkinType) {
      filtered = filtered.filter(p => p.skin_type === selectedSkinType);
    }
    if (searchQuery) {
      filtered = filtered.filter(p => 
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.brand.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    
    setFilteredProducts(filtered);
  };

  const handleLogin = async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      localStorage.setItem('token', response.data.access_token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      setUser(response.data.user);
      setShowAuth(false);
      loadCart();
    } catch (error) {
      alert('Error en login: ' + (error.response?.data?.detail || 'Credenciales inválidas'));
    }
  };

  const handleRegister = async (email, password, fullName, phone) => {
    try {
      const response = await api.post('/auth/register', { 
        email, 
        password, 
        full_name: fullName, 
        phone 
      });
      localStorage.setItem('token', response.data.access_token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      setUser(response.data.user);
      setShowAuth(false);
      loadCart();
    } catch (error) {
      alert('Error en registro: ' + (error.response?.data?.detail || 'Error al registrar'));
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setCart({ items: [], count: 0, total: 0 });
  };

  const addToCart = async (productId) => {
    if (!user) {
      alert('Debes iniciar sesión para agregar al carrito');
      setShowAuth(true);
      return;
    }

    try {
      await api.post('/cart', { product_id: productId, quantity: 1 });
      loadCart();
      
      const button = document.querySelector(`[data-product-id="${productId}"]`);
      if (button) {
        button.classList.add('added');
        setTimeout(() => button.classList.remove('added'), 1000);
      }
    } catch (error) {
      alert('Error al agregar al carrito');
    }
  };

  const removeFromCart = async (productId) => {
    try {
      await api.delete(`/cart/${productId}`);
      loadCart();
    } catch (error) {
      console.error('Error removing from cart:', error);
    }
  };

  const updateCartQuantity = async (productId, quantity) => {
    try {
      await api.put(`/cart/${productId}?quantity=${quantity}`);
      loadCart();
    } catch (error) {
      console.error('Error updating quantity:', error);
    }
  };

  const handleCheckout = async (checkoutData) => {
    try {
      const response = await api.post('/checkout', checkoutData);
      alert('¡Datos de checkout recibidos! Procesamiento de pago en Fase 2 🎉');
      setShowCheckout(false);
      setShowCart(false);
      loadCart();
    } catch (error) {
      alert('Error en checkout: ' + (error.response?.data?.detail || 'Error'));
    }
  };

  return (
    <div className="app">
      {/* Hero Header */}
      <header className="hero-header">
        <div className="hero-gradient-overlay"></div>
        <nav className="navbar">
          <div className="nav-content">
            <div className="logo">
              <Sparkles size={32} />
              <span className="logo-text">BeautyCompare</span>
            </div>
            
            <div className="nav-links desktop-only">
              <a href="#productos">Productos</a>
              <a href="#marcas">Marcas</a>
              <a href="#ofertas">Ofertas</a>
            </div>
            
            <div className="nav-actions">
              {user ? (
                <>
                  <div className="user-menu">
                    <User size={20} />
                    <span>{user.full_name}</span>
                    <button onClick={handleLogout} className="logout-btn">
                      <LogOut size={18} />
                    </button>
                  </div>
                  <button className="cart-button" onClick={() => setShowCart(!showCart)}>
                    <ShoppingCart size={24} />
                    {cart.count > 0 && <span className="cart-badge">{cart.count}</span>}
                  </button>
                </>
              ) : (
                <button className="login-btn" onClick={() => setShowAuth(true)}>
                  <User size={20} />
                  Ingresar
                </button>
              )}
            </div>
          </div>
        </nav>

        <div className="hero-content">
          <div className="hero-text">
            <h1 className="hero-title">
              Los Mejores Precios<br />
              <span className="gradient-text">En Maquillaje de Lujo</span>
            </h1>
            <p className="hero-subtitle">
              Comparamos con Sephora, Ulta y más para garantizarte el mejor precio.
              <span className="savings-tag">
                <TrendingDown size={18} />
                Ahorra hasta 30%
              </span>
            </p>
          </div>
          
          <div className="search-box">
            <Search className="search-icon" size={20} />
            <input
              type="text"
              placeholder="Busca tu producto ideal... (MAC, labial, base, etc)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
          </div>
        </div>
      </header>

      {/* Filters Section */}
      <section className="filters-section">
        <div className="container">
          <div className="filters-grid">
            <div className="filter-group">
              <label>Categoría</label>
              <select value={selectedCategory} onChange={(e) => {
                setSelectedCategory(e.target.value);
                setSelectedSubcategory('');
              }}>
                {categories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat === 'all' ? 'Todas' : cat}
                  </option>
                ))}
              </select>
            </div>

            {subcategories.length > 0 && (
              <div className="filter-group">
                <label>Subcategoría</label>
                <select value={selectedSubcategory} onChange={(e) => setSelectedSubcategory(e.target.value)}>
                  <option value="">Todas</option>
                  {subcategories.map(sub => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="filter-group">
              <label>Marca</label>
              <select value={selectedBrand} onChange={(e) => setSelectedBrand(e.target.value)}>
                <option value="">Todas</option>
                {brands.map(brand => (
                  <option key={brand} value={brand}>{brand}</option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label>Tipo de Piel</label>
              <select value={selectedSkinType} onChange={(e) => setSelectedSkinType(e.target.value)}>
                <option value="">Todos</option>
                <option value="Grasa">Grasa</option>
                <option value="Seca">Seca</option>
                <option value="Mixta">Mixta</option>
                <option value="Todo tipo">Todo tipo</option>
              </select>
            </div>
          </div>

          <div className="results-count">
            {filteredProducts.length} productos encontrados
          </div>
        </div>
      </section>

      {/* Products Grid */}
      <section className="products-section">
        <div className="container">
          {loading ? (
            <div className="loading">
              <div className="spinner"></div>
              <p>Cargando productos...</p>
            </div>
          ) : (
            <div className="products-grid">
              {filteredProducts.map(product => (
                <ProductCard 
                  key={product.id} 
                  product={product} 
                  onAddToCart={addToCart}
                  onClick={() => setSelectedProduct(product)}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Cart Sidebar */}
      {showCart && (
        <CartSidebar 
          cart={cart}
          onClose={() => setShowCart(false)}
          onRemove={removeFromCart}
          onUpdateQuantity={updateCartQuantity}
          onCheckout={() => {
            setShowCart(false);
            setShowCheckout(true);
          }}
        />
      )}

      {/* Product Modal */}
      {selectedProduct && (
        <ProductModal 
          product={selectedProduct} 
          onClose={() => setSelectedProduct(null)}
          onAddToCart={addToCart}
        />
      )}

      {/* Auth Modal */}
      {showAuth && (
        <AuthModal
          mode={authMode}
          onClose={() => setShowAuth(false)}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onSwitchMode={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
        />
      )}

      {/* Checkout Modal */}
      {showCheckout && (
        <CheckoutModal
          onClose={() => setShowCheckout(false)}
          onSubmit={handleCheckout}
          total={cart.total}
        />
      )}
    </div>
  );
}

// Components
function ProductCard({ product, onAddToCart, onClick }) {
  const savings = product.savings || 0;
  const hasSavings = savings > 0;

  return (
    <div className="product-card" onClick={onClick}>
      {hasSavings && (
        <div className="savings-badge">
          <TrendingDown size={14} />
          ${savings.toFixed(0)}
        </div>
      )}
      
      <div className="product-image">
        <img src={product.image_url} alt={product.name} loading="lazy" />
      </div>
      
      <div className="product-info">
        <p className="product-brand">{product.brand}</p>
        <h3 className="product-name">{product.name}</h3>
        
        <div className="product-rating">
          <div className="stars">
            {[...Array(5)].map((_, i) => (
              <Star 
                key={i} 
                size={14} 
                fill={i < Math.floor(product.rating) ? '#FBBF24' : 'none'}
                stroke={i < Math.floor(product.rating) ? '#FBBF24' : '#CBD5E0'}
              />
            ))}
          </div>
          <span className="reviews-count">({product.reviews_count?.toLocaleString()})</span>
        </div>
        
        <div className="product-pricing">
          <span className="our-price">${product.our_price?.toFixed(2)}</span>
          {product.best_competitor_price && (
            <span className="competitor-price">${product.best_competitor_price?.toFixed(2)}</span>
          )}
        </div>
        
        <button 
          className="add-to-cart-btn"
          data-product-id={product.id}
          onClick={(e) => {
            e.stopPropagation();
            onAddToCart(product.id);
          }}
        >
          <ShoppingCart size={18} />
          Agregar al Carrito
        </button>
      </div>
    </div>
  );
}

function ProductModal({ product, onClose, onAddToCart }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content product-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <X size={24} />
        </button>
        
        <div className="modal-grid">
          <div className="modal-image">
            <img src={product.image_url} alt={product.name} />
          </div>
          
          <div className="modal-info">
            <p className="modal-brand">{product.brand}</p>
            <h2 className="modal-title">{product.name}</h2>
            
            <div className="modal-tags">
              {product.category && <span className="tag">{product.category}</span>}
              {product.subcategory && <span className="tag">{product.subcategory}</span>}
              {product.skin_type && <span className="tag">{product.skin_type}</span>}
              {product.finish && <span className="tag">{product.finish}</span>}
            </div>
            
            <div className="modal-rating">
              <div className="stars">
                {[...Array(5)].map((_, i) => (
                  <Star 
                    key={i} 
                    size={18} 
                    fill={i < Math.floor(product.rating) ? '#FBBF24' : 'none'}
                    stroke={i < Math.floor(product.rating) ? '#FBBF24' : '#CBD5E0'}
                  />
                ))}
              </div>
              <span>{product.rating} ({product.reviews_count?.toLocaleString()} reseñas)</span>
            </div>
            
            <p className="modal-description">{product.description}</p>
            
            <div className="modal-price-section">
              <div className="price-header">
                <h3>Nuestro Precio</h3>
                <span className="main-price">${product.our_price?.toFixed(2)}</span>
              </div>
              
              {product.competitor_prices && product.competitor_prices.length > 0 && (
                <div className="price-comparison">
                  <h4>Comparación de Precios</h4>
                  <div className="competitor-list">
                    {product.competitor_prices.map((comp, idx) => (
                      <div key={idx} className="competitor-item">
                        <span className="competitor-name">{comp.competitor_name}</span>
                        <span className="competitor-price">${comp.price?.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                  {product.savings > 0 && (
                    <div className="savings-highlight">
                      <TrendingDown size={20} />
                      <span>Ahorras ${product.savings?.toFixed(2)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
            
            <button 
              className="add-to-cart-btn large"
              onClick={() => {
                onAddToCart(product.id);
                onClose();
              }}
            >
              <ShoppingCart size={20} />
              Agregar al Carrito
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CartSidebar({ cart, onClose, onRemove, onUpdateQuantity, onCheckout }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="cart-sidebar" onClick={(e) => e.stopPropagation()}>
        <div className="cart-header">
          <h2>Tu Carrito</h2>
          <button onClick={onClose}>
            <X size={24} />
          </button>
        </div>
        
        <div className="cart-items">
          {cart.items && cart.items.length > 0 ? (
            cart.items.map(item => (
              <div key={item.id} className="cart-item">
                <img src={item.product.image_url} alt={item.product.name} />
                <div className="cart-item-info">
                  <h4>{item.product.name}</h4>
                  <p className="brand">{item.product.brand}</p>
                  <div className="quantity-controls">
                    <button onClick={() => onUpdateQuantity(item.product.id, item.quantity - 1)}>-</button>
                    <span>{item.quantity}</span>
                    <button onClick={() => onUpdateQuantity(item.product.id, item.quantity + 1)}>+</button>
                  </div>
                </div>
                <div className="cart-item-price">
                  <p className="price">${(item.product.our_price * item.quantity).toFixed(2)}</p>
                  <button className="remove-btn" onClick={() => onRemove(item.product.id)}>×</button>
                </div>
              </div>
            ))
          ) : (
            <div className="empty-cart">
              <ShoppingCart size={64} />
              <p>Tu carrito está vacío</p>
            </div>
          )}
        </div>
        
        {cart.items && cart.items.length > 0 && (
          <div className="cart-footer">
            <div className="cart-total">
              <span>Total:</span>
              <span className="total-amount">${cart.total?.toFixed(2)}</span>
            </div>
            <button className="checkout-btn" onClick={onCheckout}>
              Proceder al Pago
              <ChevronRight size={20} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function AuthModal({ mode, onClose, onLogin, onRegister, onSwitchMode }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (mode === 'login') {
      onLogin(email, password);
    } else {
      onRegister(email, password, fullName, phone);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content auth-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <X size={24} />
        </button>
        
        <h2>{mode === 'login' ? 'Iniciar Sesión' : 'Registrarse'}</h2>
        
        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
              <input
                type="text"
                placeholder="Nombre completo"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <input
                type="tel"
                placeholder="Teléfono (opcional)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </>
          )}
          
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          
          <input
            type="password"
            placeholder="Contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
          />
          
          {mode === 'register' && (
            <p className="password-hint">
              Mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número, 1 símbolo
            </p>
          )}
          
          <button type="submit" className="submit-btn">
            {mode === 'login' ? 'Ingresar' : 'Registrarse'}
          </button>
        </form>
        
        <p className="switch-mode">
          {mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}
          <button onClick={onSwitchMode}>
            {mode === 'login' ? 'Regístrate' : 'Inicia sesión'}
          </button>
        </p>

        {mode === 'login' && (
          <div className="demo-credentials">
            <p><strong>Usuarios de prueba:</strong></p>
            <p>Cliente: cliente@test.com / Cliente123!</p>
            <p>Admin: admin@beautycompare.com / Admin123!</p>
          </div>
        )}
      </div>
    </div>
  );
}

function CheckoutModal({ onClose, onSubmit, total }) {
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zip_code: '',
    country: 'México'
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content checkout-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <X size={24} />
        </button>
        
        <h2>Datos de Envío</h2>
        <p className="checkout-subtitle">Total a pagar: ${total?.toFixed(2)}</p>
        
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <input
              type="text"
              name="full_name"
              placeholder="Nombre completo *"
              value={formData.full_name}
              onChange={handleChange}
              required
            />
          </div>
          
          <div className="form-row">
            <input
              type="email"
              name="email"
              placeholder="Email *"
              value={formData.email}
              onChange={handleChange}
              required
            />
            <input
              type="tel"
              name="phone"
              placeholder="Teléfono *"
              value={formData.phone}
              onChange={handleChange}
              required
            />
          </div>
          
          <div className="form-row">
            <input
              type="text"
              name="address"
              placeholder="Dirección completa *"
              value={formData.address}
              onChange={handleChange}
              required
            />
          </div>
          
          <div className="form-row">
            <input
              type="text"
              name="city"
              placeholder="Ciudad *"
              value={formData.city}
              onChange={handleChange}
              required
            />
            <input
              type="text"
              name="state"
              placeholder="Estado *"
              value={formData.state}
              onChange={handleChange}
              required
            />
          </div>
          
          <div className="form-row">
            <input
              type="text"
              name="zip_code"
              placeholder="Código Postal *"
              value={formData.zip_code}
              onChange={handleChange}
              required
            />
            <input
              type="text"
              name="country"
              placeholder="País"
              value={formData.country}
              onChange={handleChange}
              disabled
            />
          </div>
          
          <p className="payment-note">
            📝 El procesamiento de pago se implementará en la Fase 2
          </p>
          
          <button type="submit" className="submit-btn">
            Confirmar Datos
            <ChevronRight size={20} />
          </button>
        </form>
      </div>
    </div>
  );
}

export default App;
