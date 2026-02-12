from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, JSON, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
from datetime import datetime

Base = declarative_base()

class Product(Base):
    __tablename__ = "products"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    brand = Column(String, nullable=False)
    category = Column(String, nullable=False)  # Base, Labios, Ojos, etc.
    subcategory = Column(String)  # Base Líquida, Gloss, Delineador, etc.
    description = Column(Text)
    our_price = Column(Float, nullable=False)
    image_url = Column(String, nullable=False)
    rating = Column(Float, default=4.5)
    reviews_count = Column(Integer, default=0)
    stock = Column(Integer, default=100)
    
    # Additional attributes for filtering
    skin_type = Column(String)  # Grasa, Seca, Mixta, Todo tipo
    color = Column(String)  # For lipsticks, eyeshadows, etc.
    finish = Column(String)  # Matte, Satin, Glossy, Metallic
    
    created_at = Column(DateTime, default=datetime.utcnow)

class CompetitorPrice(Base):
    __tablename__ = "competitor_prices"
    
    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"))
    competitor_name = Column(String, nullable=False)
    price = Column(Float, nullable=False)
    url = Column(String)
    last_updated = Column(DateTime, default=datetime.utcnow)
    
    product = relationship("Product", backref="competitor_prices")

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, nullable=False, index=True)
    full_name = Column(String, nullable=False)
    hashed_password = Column(String, nullable=False)
    phone = Column(String)
    role = Column(String, default="cliente")  # cliente, admin
    created_at = Column(DateTime, default=datetime.utcnow)
    is_active = Column(Integer, default=1)

class CartItem(Base):
    __tablename__ = "cart_items"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    product_id = Column(Integer, ForeignKey("products.id"))
    quantity = Column(Integer, default=1)
    added_at = Column(DateTime, default=datetime.utcnow)
    
    user = relationship("User", backref="cart_items")
    product = relationship("Product")
