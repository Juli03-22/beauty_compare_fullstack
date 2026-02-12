from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field, validator
from datetime import datetime, timedelta
from passlib.context import CryptContext
import jwt
import re
import logging
from functools import wraps
import database
import models

# Configuración de logging (Control 8: Audit Log Management)
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('audit.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)
audit_logger = logging.getLogger('audit')

app = FastAPI(title="BeautyCompare API v2.0")

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security setup
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")
security = HTTPBearer()
SECRET_KEY = "beautcompare_secret_key_2026_super_secure"  # En producción usar env var
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

# ============== SCHEMAS ==============

class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=100)
    phone: Optional[str] = None
    
    @validator('password')
    def validate_password(cls, v):
        if not re.search(r'[A-Z]', v):
            raise ValueError('Password must contain at least one uppercase letter')
        if not re.search(r'[a-z]', v):
            raise ValueError('Password must contain at least one lowercase letter')
        if not re.search(r'\d', v):
            raise ValueError('Password must contain at least one number')
        if not re.search(r'[!@#$%^&*(),.?":{}|<>]', v):
            raise ValueError('Password must contain at least one special character')
        return v
    
    @validator('phone')
    def validate_phone(cls, v):
        if v and not re.match(r'^\+?1?\d{10,15}$', v):
            raise ValueError('Invalid phone number')
        return v

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: dict

class CompetitorPriceResponse(BaseModel):
    competitor_name: str
    price: float
    
    class Config:
        from_attributes = True

class ProductResponse(BaseModel):
    id: int
    name: str
    brand: str
    category: str
    subcategory: Optional[str]
    description: Optional[str]
    our_price: float
    image_url: str
    rating: float
    reviews_count: int
    stock: int
    skin_type: Optional[str]
    color: Optional[str]
    finish: Optional[str]
    competitor_prices: List[CompetitorPriceResponse] = []
    savings: Optional[float] = None
    best_competitor_price: Optional[float] = None
    
    class Config:
        from_attributes = True

class AddToCartRequest(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=10)

class CheckoutRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    phone: str
    address: str = Field(..., min_length=10, max_length=200)
    city: str
    state: str
    zip_code: str
    country: str = "México"

# ============== AUTHENTICATION & AUTHORIZATION ==============

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def decode_token(token: str):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(database.get_db)
):
    token = credentials.credentials
    payload = decode_token(token)
    user_id = payload.get("sub")
    if user_id is None:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    
    # Audit log
    audit_logger.info(f"User {user.email} accessed protected resource")
    return user

def require_role(role: str):
    def role_checker(current_user: models.User = Depends(get_current_user)):
        if current_user.role != role:
            audit_logger.warning(f"User {current_user.email} attempted unauthorized access (required: {role}, has: {current_user.role})")
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user
    return role_checker

# ============== STARTUP ==============

@app.on_event("startup")
async def startup_event():
    database.init_db_v2()
    logger.info("BeautyCompare API v2.0 started successfully")

# ============== AUTH ENDPOINTS ==============

@app.post("/api/auth/register", response_model=Token)
async def register(user_data: UserRegister, db: Session = Depends(database.get_db)):
    # Check if user exists
    existing_user = db.query(models.User).filter(models.User.email == user_data.email).first()
    if existing_user:
        audit_logger.warning(f"Registration attempt with existing email: {user_data.email}")
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create user
    hashed_pwd = hash_password(user_data.password)
    new_user = models.User(
        email=user_data.email,
        full_name=user_data.full_name,
        hashed_password=hashed_pwd,
        phone=user_data.phone,
        role="cliente"  # Default role
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    # Create token
    access_token = create_access_token(data={"sub": str(new_user.id), "role": new_user.role})
    
    audit_logger.info(f"New user registered: {new_user.email}")
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": new_user.id,
            "email": new_user.email,
            "full_name": new_user.full_name,
            "role": new_user.role
        }
    }

@app.post("/api/auth/login", response_model=Token)
async def login(credentials: UserLogin, db: Session = Depends(database.get_db)):
    user = db.query(models.User).filter(models.User.email == credentials.email).first()
    
    if not user or not verify_password(credentials.password, user.hashed_password):
        audit_logger.warning(f"Failed login attempt for email: {credentials.email}")
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    
    access_token = create_access_token(data={"sub": str(user.id), "role": user.role})
    
    audit_logger.info(f"User logged in: {user.email}")
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role
        }
    }

@app.get("/api/auth/me")
async def get_me(current_user: models.User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role
    }

# ============== PRODUCT ENDPOINTS ==============

@app.get("/api/products", response_model=List[ProductResponse])
async def get_products(
    category: Optional[str] = None,
    subcategory: Optional[str] = None,
    brand: Optional[str] = None,
    skin_type: Optional[str] = None,
    color: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(database.get_db)
):
    query = db.query(models.Product)
    
    if category and category != 'all':
        query = query.filter(models.Product.category == category)
    if subcategory:
        query = query.filter(models.Product.subcategory == subcategory)
    if brand:
        query = query.filter(models.Product.brand == brand)
    if skin_type:
        query = query.filter(models.Product.skin_type == skin_type)
    if color:
        query = query.filter(models.Product.color.contains(color))
    if search:
        query = query.filter(
            models.Product.name.contains(search) | 
            models.Product.brand.contains(search)
        )
    
    products = query.all()
    
    result = []
    for product in products:
        product_dict = {
            "id": product.id,
            "name": product.name,
            "brand": product.brand,
            "category": product.category,
            "subcategory": product.subcategory,
            "description": product.description,
            "our_price": product.our_price,
            "image_url": product.image_url,
            "rating": product.rating,
            "reviews_count": product.reviews_count,
            "stock": product.stock,
            "skin_type": product.skin_type,
            "color": product.color,
            "finish": product.finish,
            "competitor_prices": product.competitor_prices
        }
        
        if product.competitor_prices:
            competitor_prices_list = [cp.price for cp in product.competitor_prices]
            best_comp_price = min(competitor_prices_list)
            product_dict["best_competitor_price"] = best_comp_price
            product_dict["savings"] = best_comp_price - product.our_price
        
        result.append(product_dict)
    
    return result

@app.get("/api/products/{product_id}", response_model=ProductResponse)
async def get_product(product_id: int, db: Session = Depends(database.get_db)):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    product_dict = {
        "id": product.id,
        "name": product.name,
        "brand": product.brand,
        "category": product.category,
        "subcategory": product.subcategory,
        "description": product.description,
        "our_price": product.our_price,
        "image_url": product.image_url,
        "rating": product.rating,
        "reviews_count": product.reviews_count,
        "stock": product.stock,
        "skin_type": product.skin_type,
        "color": product.color,
        "finish": product.finish,
        "competitor_prices": product.competitor_prices
    }
    
    if product.competitor_prices:
        competitor_prices_list = [cp.price for cp in product.competitor_prices]
        best_comp_price = min(competitor_prices_list)
        product_dict["best_competitor_price"] = best_comp_price
        product_dict["savings"] = best_comp_price - product.our_price
    
    return product_dict

@app.get("/api/categories")
async def get_categories(db: Session = Depends(database.get_db)):
    categories = db.query(models.Product.category).distinct().all()
    return [cat[0] for cat in categories]

@app.get("/api/subcategories")
async def get_subcategories(category: Optional[str] = None, db: Session = Depends(database.get_db)):
    query = db.query(models.Product.subcategory).filter(models.Product.subcategory.isnot(None))
    if category:
        query = query.filter(models.Product.category == category)
    subcategories = query.distinct().all()
    return [sub[0] for sub in subcategories if sub[0]]

@app.get("/api/brands")
async def get_brands(db: Session = Depends(database.get_db)):
    brands = db.query(models.Product.brand).distinct().order_by(models.Product.brand).all()
    return [brand[0] for brand in brands]

# ============== CART ENDPOINTS ==============

cart_storage = {}

@app.post("/api/cart")
async def add_to_cart(
    request: AddToCartRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db)
):
    product = db.query(models.Product).filter(models.Product.id == request.product_id).first()
    
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    user_id = str(current_user.id)
    if user_id not in cart_storage:
        cart_storage[user_id] = {}
    
    if request.product_id in cart_storage[user_id]:
        cart_storage[user_id][request.product_id] += request.quantity
    else:
        cart_storage[user_id][request.product_id] = request.quantity
    
    audit_logger.info(f"User {current_user.email} added product {product.name} to cart")
    
    return {
        "message": "Product added to cart",
        "cart_count": sum(cart_storage[user_id].values())
    }

@app.get("/api/cart")
async def get_cart(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db)
):
    user_id = str(current_user.id)
    if user_id not in cart_storage:
        return {"items": [], "total": 0, "count": 0}
    
    items = []
    total = 0
    
    for product_id, quantity in cart_storage[user_id].items():
        product = db.query(models.Product).filter(models.Product.id == product_id).first()
        if product:
            product_dict = {
                "id": product.id,
                "name": product.name,
                "brand": product.brand,
                "category": product.category,
                "our_price": product.our_price,
                "image_url": product.image_url
            }
            
            items.append({
                "id": product_id,
                "product": product_dict,
                "quantity": quantity
            })
            total += product.our_price * quantity
    
    return {
        "items": items,
        "total": total,
        "count": sum(cart_storage[user_id].values())
    }

@app.delete("/api/cart/{product_id}")
async def remove_from_cart(
    product_id: int,
    current_user: models.User = Depends(get_current_user)
):
    user_id = str(current_user.id)
    if user_id in cart_storage and product_id in cart_storage[user_id]:
        del cart_storage[user_id][product_id]
        audit_logger.info(f"User {current_user.email} removed product {product_id} from cart")
        return {
            "message": "Product removed from cart",
            "cart_count": sum(cart_storage[user_id].values()) if cart_storage[user_id] else 0
        }
    
    raise HTTPException(status_code=404, detail="Product not found in cart")

@app.put("/api/cart/{product_id}")
async def update_cart_quantity(
    product_id: int,
    quantity: int,
    current_user: models.User = Depends(get_current_user)
):
    user_id = str(current_user.id)
    if user_id not in cart_storage:
        raise HTTPException(status_code=404, detail="Cart is empty")
    
    if quantity <= 0:
        if product_id in cart_storage[user_id]:
            del cart_storage[user_id][product_id]
    else:
        cart_storage[user_id][product_id] = quantity
    
    return {
        "message": "Quantity updated",
        "cart_count": sum(cart_storage[user_id].values()) if cart_storage[user_id] else 0
    }

# ============== CHECKOUT ENDPOINT ==============

@app.post("/api/checkout")
async def checkout(
    checkout_data: CheckoutRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db)
):
    user_id = str(current_user.id)
    
    if user_id not in cart_storage or not cart_storage[user_id]:
        raise HTTPException(status_code=400, detail="Cart is empty")
    
    # Calculate total
    total = 0
    items = []
    for product_id, quantity in cart_storage[user_id].items():
        product = db.query(models.Product).filter(models.Product.id == product_id).first()
        if product:
            total += product.our_price * quantity
            items.append({
                "product_id": product_id,
                "name": product.name,
                "quantity": quantity,
                "price": product.our_price
            })
    
    # Log the checkout attempt
    audit_logger.info(
        f"User {current_user.email} initiated checkout - "
        f"Total: ${total}, Items: {len(items)}, "
        f"Address: {checkout_data.city}, {checkout_data.state}"
    )
    
    # Clear cart
    cart_storage[user_id] = {}
    
    return {
        "message": "Checkout data received successfully",
        "order_summary": {
            "items": items,
            "total": total,
            "shipping_address": {
                "full_name": checkout_data.full_name,
                "address": checkout_data.address,
                "city": checkout_data.city,
                "state": checkout_data.state,
                "zip_code": checkout_data.zip_code
            }
        },
        "note": "Payment processing will be implemented in Phase 2"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
