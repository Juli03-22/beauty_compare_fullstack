from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from models import Base, Product, CompetitorPrice, User
from passlib.context import CryptContext
from products_data import get_products_database

DATABASE_URL = "sqlite:///./beautycompare_v2.db"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db_v2():
    """Initialize database with 100+ luxury makeup products"""
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    
    # Check if products already exist
    if db.query(Product).first():
        db.close()
        return
    
    print("🌟 Initializing BeautyCompare v2.0 Database...")
    
    # Create admin user
    admin = User(
        email="admin@beautycompare.com",
        full_name="Admin BeautyCompare",
        hashed_password=pwd_context.hash("Admin123!"),
        role="admin"
    )
    db.add(admin)
    print("✅ Admin user created")
    
    # Create test customer
    customer = User(
        email="cliente@test.com",
        full_name="Cliente Test",
        hashed_password=pwd_context.hash("Cliente123!"),
        phone="+5219981234567",
        role="cliente"
    )
    db.add(customer)
    print("✅ Test customer created")
    
    # Get all products from products_data
    products_data = get_products_database()
    
    print(f"📦 Loading {len(products_data)} premium products...")
    
    # Add all products with their competitor prices
    for idx, product_data in enumerate(products_data, 1):
        # Extract competitors before creating product
        competitors = product_data.pop("competitors", [])
        
        # Create product
        product = Product(
            name=product_data["name"],
            brand=product_data["brand"],
            category=product_data["category"],
            subcategory=product_data.get("subcategory"),
            description=product_data.get("description"),
            our_price=product_data["our_price"],
            image_url=product_data["image_url"],
            rating=product_data.get("rating", 4.5),
            reviews_count=product_data.get("reviews_count", 1000),
            stock=100,
            skin_type=product_data.get("skin_type"),
            color=product_data.get("color"),
            finish=product_data.get("finish")
        )
        
        db.add(product)
        db.flush()  # Get the product.id
        
        # Add competitor prices
        for comp_name, comp_price in competitors:
            comp_price_obj = CompetitorPrice(
                product_id=product.id,
                competitor_name=comp_name,
                price=comp_price
            )
            db.add(comp_price_obj)
        
        if idx % 10 == 0:
            print(f"  ⏳ Loaded {idx}/{len(products_data)} products...")
    
    db.commit()
    db.close()
    
    print("✅ Database initialized successfully!")
    print(f"📊 Total products loaded: {len(products_data)}")
    print("\n🔐 Login credentials:")
    print("  Admin: admin@beautycompare.com / Admin123!")
    print("  Cliente: cliente@test.com / Cliente123!")
    print("\n🌟 BeautyCompare v2.0 is ready to rock!")
